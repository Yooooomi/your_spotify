// What came out when: the releases of a period, how soon they were first
// played, and old songs heard for the first time
import { dayIn } from "../../tools/date";
import {
  daysToFirstPlay,
  earliestRelease,
  inRange,
  isValidRelease,
  median,
  releaseYear,
} from "../../tools/releaseDates";
import { AlbumModel, InfosModel, TrackModel } from "../Models";
import { notRemoved } from "../schemas/info";
import { User } from "../schemas/user";
import { allListens, findArtists, findTracks, keepOrder } from "./discoveries";
import { getTimezone } from "./statsTools";

// Day one, the first week
const FIRST_WEEK_DAYS = 6;
// First heard at least this many calendar years after the release year
const OLD_YEARS = 5;
// Fastest on: artists with at least this many releases with a known delay
const FASTEST_MIN_RELEASES = 3;
// Spotify's "Various Artists", the first artist of most compilations
const VARIOUS_ARTISTS = "0LyfQWJT6nXafLPZqxe9Of";

type ReleaseRow = {
  plays: number;
  releaseDate: string;
  firstPlay: Date;
  days: number | null;
};

export const countsOf = (items: { days: number | null }[]) => {
  const known = items.flatMap(({ days }) => (days === null ? [] : [days]));
  return {
    releases: items.length,
    dayOne: known.filter((days) => days === 0).length,
    firstWeek: known.filter((days) => days <= FIRST_WEEK_DAYS).length,
    medianDays: median(known),
  };
};

type AlbumDoc = {
  id: string;
  release_date?: string;
  album_type?: string;
  artists?: string[];
};

// A release that counts as an album: no compilation, no Various Artists
const isOwnRelease = (album: AlbumDoc) =>
  album.album_type !== "compilation" && album.artists?.[0] !== VARIOUS_ARTISTS;

const byPlays = (a: { id: string; plays: number }, b: typeof a) =>
  b.plays - a.plays || a.id.localeCompare(b.id);

export async function loadReleaseDates(
  rows: { _id: { track: string; album: string } }[],
  includeAlbums = false,
) {
  const loadAlbums = async (ids: Set<string>) =>
    ids.size === 0
      ? []
      : AlbumModel.find(
          { id: { $in: [...ids] } },
          { _id: 0, id: 1, release_date: 1, album_type: 1, artists: 1 },
        ).lean<AlbumDoc[]>();
  const [tracks, albums] = await Promise.all([
    rows.length === 0
      ? []
      : TrackModel.find(
          { id: { $in: [...new Set(rows.map((row) => row._id.track))] } },
          { _id: 0, id: 1, releaseDate: 1 },
        ).lean<{ id: string; releaseDate?: string }[]>(),
    includeAlbums
      ? loadAlbums(new Set(rows.map((row) => row._id.album)))
      : null,
  ]);
  const stored = new Map<string, string>();
  for (const { id, releaseDate } of tracks) {
    if (isValidRelease(releaseDate)) stored.set(id, releaseDate);
  }
  // Songs added since the last refresh still need the played album's date.
  const needed =
    albums ??
    (await loadAlbums(
      new Set(
        rows
          .filter(({ _id }) => !stored.has(_id.track))
          .map(({ _id }) => _id.album),
      ),
    ));
  return {
    stored,
    albumById: new Map(needed.map((album) => [album.id, album])),
  };
}

// The period's plays per song and per album, with each song's release: its
// stored earliest release, or that of the albums it was played from
async function periodReleases(
  user: User,
  start: Date,
  end: Date,
  includeAlbums = false,
) {
  const rows: { _id: { track: string; album: string }; plays: number }[] =
    await InfosModel.aggregate([
      {
        $match: {
          ...allListens(user).$match,
          played_at: { $gt: start, $lt: end },
        },
      },
      {
        $group: {
          _id: { track: "$id", album: "$albumId" },
          plays: { $sum: 1 },
        },
      },
    ]);
  const { stored, albumById } = await loadReleaseDates(rows, includeAlbums);

  const songs = new Map<string, { plays: number; dates: string[] }>();
  const albumPlays = new Map<string, number>();
  for (const { _id, plays } of rows) {
    const song = songs.get(_id.track) ?? { plays: 0, dates: [] };
    song.plays += plays;
    song.dates.push(albumById.get(_id.album)?.release_date ?? "");
    songs.set(_id.track, song);
    if (includeAlbums) {
      albumPlays.set(_id.album, (albumPlays.get(_id.album) ?? 0) + plays);
    }
  }
  return {
    songs: [...songs].flatMap(([id, { plays, dates }]) => {
      const releaseDate = stored.get(id) ?? earliestRelease(dates);
      return releaseDate ? [{ id, plays, releaseDate }] : [];
    }),
    albums: [...albumPlays].flatMap(([id, plays]) => {
      const album = albumById.get(id);
      return album && isValidRelease(album.release_date) && isOwnRelease(album)
        ? [{ id, plays, releaseDate: album.release_date }]
        : [];
    }),
  };
}

// First play of each song or album, and the start of the history, both over
// the listens the stats count
async function firstPlays(user: User, field: "id" | "albumId", ids: string[]) {
  if (ids.length === 0) {
    return new Map<string, Date>();
  }
  const rows: { _id: string; first: Date }[] = await InfosModel.aggregate([
    { $match: { ...allListens(user).$match, [field]: { $in: ids } } },
    { $group: { _id: `$${field}`, first: { $min: "$played_at" } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.first]));
}

async function historyStart(user: User) {
  const first = await InfosModel.findOne(
    { owner: user._id, blacklistedBy: { $exists: false } },
    { played_at: 1 },
  )
    .sort({ played_at: 1 })
    .lean();
  return first?.played_at ?? new Date();
}

// Adds the first play and the delay, drops items never played (none should be)
async function withDelays<T extends { id: string; releaseDate: string }>(
  user: User,
  field: "id" | "albumId",
  items: T[],
  startDay: string,
) {
  const day = dayIn(getTimezone(user.settings.timezone));
  const firsts = await firstPlays(
    user,
    field,
    items.map((item) => item.id),
  );
  return items.flatMap((item) => {
    const firstPlay = firsts.get(item.id);
    return firstPlay
      ? [
          {
            ...item,
            firstPlay,
            days: daysToFirstPlay(item.releaseDate, day(firstPlay), startDay),
          },
        ]
      : [];
  });
}

// If a track or its cover album is still missing, fill the page from the next batch.
export async function topSongsWithAlbum<
  T extends { id: string; plays: number },
>(songs: T[], nb: number) {
  songs.sort(byPlays);
  const result: (T & {
    track: Awaited<ReturnType<typeof findTracks>>[number];
  })[] = [];
  for (let i = 0; i < songs.length && result.length < nb; i += nb) {
    const batch = songs.slice(i, i + nb);
    const ids = batch.map((song) => song.id);
    const docs = (await findTracks(ids)).filter((track) =>
      Boolean((track as { full_album?: unknown }).full_album),
    );
    result.push(
      ...keepOrder(ids, docs, (track, index) => ({ ...batch[index]!, track })),
    );
  }
  return result.slice(0, nb);
}

const findAlbums = (ids: string[]) =>
  AlbumModel.find({ id: { $in: ids } })
    .select("id name images release_date album_type artists")
    .populate("full_artists", "id name")
    .lean();

// Songs and albums released from fromDay to toDay ("YYYY-MM-DD", inclusive)
// and played in the period, most played first
export const getReleases = async (
  user: User,
  start: Date,
  end: Date,
  fromDay: string,
  toDay: string,
  nb: number,
) => {
  const period = await periodReleases(user, start, end, true);
  const released = <T extends { releaseDate: string }>(items: T[]) =>
    items.filter((item) => inRange(item.releaseDate, fromDay, toDay));
  const startDay = dayIn(getTimezone(user.settings.timezone))(
    await historyStart(user),
  );
  const [songs, albums] = await Promise.all([
    withDelays(user, "id", released(period.songs), startDay),
    withDelays(user, "albumId", released(period.albums), startDay),
  ]);
  const topAlbums = albums.sort(byPlays).slice(0, nb);
  const [topSongs, albumDocs] = await Promise.all([
    topSongsWithAlbum(songs, nb),
    findAlbums(topAlbums.map((album) => album.id)),
  ]);
  const row = ({ plays, releaseDate, firstPlay, days }: ReleaseRow) => ({
    plays,
    releaseDate,
    firstPlay,
    days,
  });
  return {
    songs: topSongs.map((song) => ({ track: song.track, ...row(song) })),
    albums: keepOrder(
      topAlbums.map((album) => album.id),
      albumDocs,
      (album, index) => ({ album, ...row(topAlbums[index]!) }),
    ),
    counts: countsOf(albums),
    songCounts: countsOf(songs),
  };
};

// Songs first heard in the period that came out at least OLD_YEARS calendar
// years before, most played first
export const getOldNewToYou = async (
  user: User,
  start: Date,
  end: Date,
  nb: number,
) => {
  const day = dayIn(getTimezone(user.settings.timezone));
  const { songs } = await periodReleases(user, start, end);
  // Only songs old enough by the end of the period can qualify
  const lastYear = Number(day(end).slice(0, 4));
  const candidates = songs.filter(
    (song) => lastYear - releaseYear(song.releaseDate) >= OLD_YEARS,
  );
  const firsts = await firstPlays(
    user,
    "id",
    candidates.map((song) => song.id),
  );
  const found = candidates.flatMap((song) => {
    const firstPlay = firsts.get(song.id);
    if (!firstPlay || firstPlay <= start || firstPlay >= end) {
      return [];
    }
    const years =
      Number(day(firstPlay).slice(0, 4)) - releaseYear(song.releaseDate);
    return years >= OLD_YEARS ? [{ ...song, firstPlay, years }] : [];
  });
  const top = await topSongsWithAlbum(found, nb);
  return top.map(({ track, plays, releaseDate, firstPlay, years }) => ({
    track,
    plays,
    releaseDate,
    firstPlay,
    days: null,
    years,
  }));
};

// Artists by the median delay of their releases, more releases first on ties
export function rankFastest(
  rows: { artist: string; days: number }[],
  minReleases = FASTEST_MIN_RELEASES,
) {
  const byArtist = new Map<string, number[]>();
  for (const { artist, days } of rows) {
    const delays = byArtist.get(artist) ?? [];
    delays.push(days);
    byArtist.set(artist, delays);
  }
  return [...byArtist]
    .filter(([, days]) => days.length >= minReleases)
    .map(([artist, days]) => ({
      artist,
      releases: days.length,
      medianDays: median(days)!,
      dayOne: days.filter((d) => d === 0).length,
    }))
    .sort(
      (a, b) =>
        a.medianDays - b.medianDays ||
        b.releases - a.releases ||
        a.artist.localeCompare(b.artist),
    );
}

// Over the whole history: the artists whose releases get played soonest
export const getFastestArtists = async (user: User, nb: number) => {
  const firsts: { _id: string; first: Date }[] = await InfosModel.aggregate([
    allListens(user),
    { $group: { _id: "$albumId", first: { $min: "$played_at" } } },
  ]);
  // The earliest first play of any album is the start of the history
  const start = firsts.reduce<Date | undefined>(
    (min, { first }) => (!min || first < min ? first : min),
    undefined,
  );
  if (!start) {
    return [];
  }
  const albums = await AlbumModel.find(
    { id: { $in: firsts.map((row) => row._id) } },
    { _id: 0, id: 1, release_date: 1, album_type: 1, artists: 1 },
  ).lean<AlbumDoc[]>();
  const albumById = new Map(albums.map((album) => [album.id, album]));
  const blacklisted = new Set(user.settings.blacklistedArtists);
  const day = dayIn(getTimezone(user.settings.timezone));
  const startDay = day(start);
  const rows = firsts.flatMap(({ _id, first }) => {
    const album = albumById.get(_id);
    const artist = album?.artists?.[0];
    if (
      !album ||
      !artist ||
      !isValidRelease(album.release_date) ||
      !isOwnRelease(album) ||
      blacklisted.has(artist)
    ) {
      return [];
    }
    const days = daysToFirstPlay(album.release_date, day(first), startDay);
    return days === null ? [] : [{ artist, days }];
  });
  const ranked = rankFastest(rows).slice(0, nb);
  const artists = await findArtists(ranked.map((row) => row.artist));
  return keepOrder(
    ranked.map((row) => row.artist),
    artists,
    (artist, index) => ({ ...ranked[index]!, artist }),
  );
};

// An album's or song's release and how soon it was first played, for its own
// page: firstPlay is the page's own first listen, so both always agree
export const releaseOf = async (
  user: User,
  firstPlay: Date,
  releaseDate: string | undefined,
) => {
  if (!isValidRelease(releaseDate)) {
    return null;
  }
  const start = await InfosModel.findOne({ owner: user._id, ...notRemoved })
    .sort({ played_at: 1 })
    .select("played_at")
    .lean();
  const day = dayIn(getTimezone(user.settings.timezone));
  return {
    date: releaseDate,
    days: start
      ? daysToFirstPlay(releaseDate, day(firstPlay), day(start.played_at))
      : null,
  };
};
