import Axios from "axios";

import { cache } from "../apiCache";
import { AdminAccount } from "../redux/modules/admin/reducer";
import { ImporterState } from "../redux/modules/import/types";
import { Playlist, PlaylistContext } from "../redux/modules/playlist/types";
import { User } from "../redux/modules/user/types";
import {
  Album,
  Artist,
  DateId,
  GlobalPreferences,
  Timesplit,
  Track,
  TrackWithAlbum,
  TrackInfo,
  TrackInfoWithFullArtistAlbum,
  SpotifyMe,
  CollaborativeMode,
  TrackWithFullArtistAlbum,
  AlbumWithFullArtist,
  SpotifyImage,
} from "../types";

const axios = Axios.create({
  baseURL: (window as any as { API_ENDPOINT: string }).API_ENDPOINT,
  withCredentials: true,
});

// Add a response interceptor
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      window.location.pathname = "/login";
    }
    return Promise.reject(error);
  },
);

const get = <T>(
  url: string,
  params: Record<string, any> = {},
): Promise<{ data: T }> =>
  axios.get(url, { params: { ...params, token: api.publicToken } });

const post = <T>(
  url: string,
  params: Record<string, any> = {},
): Promise<{ data: T }> =>
  axios.post(url, params, { params: { token: api.publicToken } });

const put = <T>(
  url: string,
  params: Record<string, any> = {},
): Promise<{ data: T }> =>
  axios.put(url, params, { params: { token: api.publicToken } });

const delet = <T>(
  url: string,
  params: Record<string, any> = {},
): Promise<{ data: T }> =>
  axios.delete(url, { params: { ...params, token: api.publicToken } });

export type ItemType = "artist" | "album" | "track";
// Where each kind of item's page lives
export const itemPath: Record<ItemType, string> = {
  artist: "/artist",
  album: "/album",
  track: "/song",
};

export type ArtistStatsResponse = {
  artist: Artist;
  firstLast: {
    first: TrackInfo & { track: Track };
    last: TrackInfo & { track: Track };
  };
  mostListened: { _id: string; count: number; track: TrackWithAlbum }[];
  albumMostListened: { _id: string; count: number; album: Album }[];
  total: { count: number; primaryCount: number; featuredCount: number };
};

type Counted<Id> = { _id: Id; plays: number; durationMs: number }[];
export type TimelineCounts = {
  months: Counted<DateId>;
  // 1 is Monday
  weekdays: Counted<number>;
  hours: Counted<number>;
};
// The item's listens, and all listens between its first and last listen
export type TimelineResponse = TimelineCounts & { overall: TimelineCounts };

// Listening of a period, see the server's insights queries. Days are
// "YYYY-MM-DD" in the stats timezone.
type Counts = { plays: number; durationMs: number };
export type OverviewResponse = Counts & {
  tracks: number;
  artists: number;
  albums: number;
  // Listened to for the first time ever in the period
  newArtists: number;
  newTracks: number;
  activeDays: number;
  // Plays per listened hour, weighted by plays (1 if plays came one by one)
  clump: number;
  busiestDay?: Counts & { date: string };
  streaks: {
    longest: { days: number; start: string; end: string } | null;
    // Up to the end of the period, or today when it is not over
    current: number;
  };
  // 1 is Monday
  heatmap: (Counts & { weekday: number; hour: number })[];
};
export type CalendarResponse = (Counts & { date: string })[];
export type TasteResponse = {
  years: (Counts & {
    year: number;
    top: {
      track?: Track & { full_album: Album; full_artists: Artist[] };
      plays: number;
    };
  })[];
  ageWhenPlayed: { fresh: number; nostalgic: number };
  albumTypes: Record<string, number>;
  explicit: { explicit: number; clean: number };
  // Plays of songs < 2 min, 2-3, 3-4, 4-5, 5 min and more
  lengths: number[];
};
export type GenresResponse = {
  totalPlays: number;
  // Plays of artists with at least one genre
  coveredPlays: number;
  genres: (Counts & {
    genre: string;
    artists: Pick<Artist, "id" | "name" | "images">[];
  })[];
};

export type ShortArtist = Pick<Artist, "id" | "name" | "images">;
// The fields the part of day query selects
export type ShortTrack = Pick<Track, "id" | "name" | "album" | "artists"> & {
  full_album: Pick<Album, "id" | "name" | "images">;
  full_artists: Pick<Artist, "id" | "name">[];
};
type NewTrack = { track: ShortTrack; plays: number; first: string };
// Release rows: when it came out ("YYYY", "YYYY-MM" or "YYYY-MM-DD") and the
// days to its first play, null when unknown
type ReleaseRow = {
  plays: number;
  releaseDate: string;
  firstPlay: string;
  days: number | null;
};
export type ReleaseSong = ReleaseRow & { track: ShortTrack };
export type ReleaseAlbum = ReleaseRow & {
  album: Pick<
    Album,
    "id" | "name" | "images" | "release_date" | "album_type"
  > & { full_artists: Pick<Artist, "id" | "name">[] };
};
// Counted over releases (albums and singles) or songs; dayOne, firstWeek and
// medianDays only over those with a known delay
export type ReleaseCounts = {
  releases: number;
  dayOne: number;
  firstWeek: number;
  medianDays: number | null;
};
export type ReleasesResponse = {
  songs: ReleaseSong[];
  albums: ReleaseAlbum[];
  counts: ReleaseCounts;
  songCounts: ReleaseCounts;
};
export type OldNewSong = ReleaseSong & { years: number };
export type FastestArtist = {
  artist: ShortArtist;
  releases: number;
  medianDays: number;
  dayOne: number;
};
export type ReleaseInfo = { date: string; days: number | null } | null;
export type DiscoveryOverviewResponse = {
  plays: number;
  newArtists: number;
  newTracks: number;
  newTracksByKnownArtists: number;
  // Plays of the songs new in the period
  newTrackPlays: number;
  // New songs by artists played before the period, and by artists first
  // heard in it, most played first
  knownArtistTracks: NewTrack[];
  newArtistTracks: NewTrack[];
  // Last play before the break and first play after it
  comebacks: {
    artist: ShortArtist;
    plays: number;
    lastBefore: string;
    back: string;
  }[];
  // Artists discovered in the period with at least 3 plays; the stuck ones
  // with their plays from 3 months after the first listen
  stick: {
    stuck: number;
    faded: number;
    early: number;
    artists: { artist: ShortArtist; late: number }[];
  };
};
// A stretch of heavy listening of a song, days as "YYYY-MM-DD" in the stats
// timezone. The first is the hook, a later one after a long break a
// comeback, other later ones "again". start: first day with plays; weeks:
// weeks starting on the user's first day of the week; ongoing: can still go on; breakDays: since the
// previous phase; shape: plays per week from 4 weeks before it
export type Phase = {
  kind: "hook" | "comeback" | "again";
  start: string;
  weeks: number;
  plays: number;
  ongoing: boolean;
  breakDays: number;
  shape: number[];
};
// A song's or artist's plays per week from the start of the week of its first
// listen to
// this week, and its phases (an artist's first one is a deep dive). knownDays: from the first listen to the hook; yearLater:
// null until a year and 3 months have passed since the hook
export type ItemPhases = {
  firstWeek: string;
  weeks: number[];
  phases: Phase[];
  knownDays: number;
  yearLater: boolean | null;
};
// A hook or comeback in a list; knownDays and yearLater are the song's (or
// artist's)
export type Hook = Phase & {
  kind: "hook" | "comeback";
  knownDays: number;
  yearLater: boolean | null;
};
export type HookedSong = Hook & { track: ShortTrack };
export type HookedArtist = Hook & { artist: ShortArtist };
export type HookSummaryResponse = {
  // Hooks and comebacks
  hooks: number;
  comebacks: number;
  clickedLate: number;
  averageWeeks: number | null;
  yearLater: { kept: number; counted: number };
  perStep: {
    _id: DateId;
    newFinds: number;
    clickedLate: number;
    cameBack: number;
  }[];
};
export type HooksPerYearResponse = { year: number; hooks: HookedSong[] }[];
// newCount: plays of songs first heard in the period and in that step
export type NewPlaysPerResponse = {
  _id: DateId | null;
  count: number;
  newCount: number;
}[];
// Most played of all time, not played lately. peak: "YYYY-MM", the month
// with the most plays
type ForgottenItem = {
  total: number;
  last: string;
  peak: string;
  peakPlays: number;
};
export type ForgottenResponse = {
  tracks: (ForgottenItem & { track: ShortTrack })[];
  artists: (ForgottenItem & { artist: ShortArtist })[];
};
// Months as "YYYY-MM" in the stats timezone, oldest era first. plays: the
// artist's or genre's plays during the era, total: all plays during it
export type Era = { from: string; to: string; plays: number; total: number };
export type ErasResponse = {
  // First and last month with plays, null without listens
  first: string | null;
  last: string | null;
  artists: (Era & {
    artist: ShortArtist;
    // The most played song of the artist during the era
    track: Pick<Track, "id" | "name"> | null;
  })[];
  // artists: the genre's most played artists during the era
  genres: (Era & { genre: string; artists: ShortArtist[] })[];
};
// Today ("YYYY-MM-DD", stats timezone) in earlier years, newest first: the
// day's plays and its most played song (the first played on ties)
export type OnThisDayResponse = {
  today: string;
  years: {
    date: string;
    plays: number;
    track: ShortTrack;
    trackPlays: number;
  }[];
};
// Played in the most different months. first: "YYYY-MM" in the stats
// timezone, years: plays per year with plays, oldest first
type LoyalItem = {
  months: number;
  total: number;
  first: string;
  years: { year: number; plays: number }[];
};
export type LoyalResponse = {
  tracks: (LoyalItem & { track: ShortTrack })[];
  artists: (LoyalItem & { artist: ShortArtist })[];
};
export type ArtistSharesResponse = {
  plays: number;
  // The period's top 10 artists
  top: { artist: ShortArtist; plays: number }[];
  // Each time step's top 5 artists, most played first. Weeks are named by
  // their first day ({ year, month, day }), on the user's first day of the week
  steps: {
    _id: DateId | null;
    plays: number;
    top: { artist: ShortArtist; plays: number }[];
  }[];
};
// Plays per release year in each time step, oldest year first
export type ReleaseYearsPerResponse = {
  _id: DateId | null;
  years: { year: number; plays: number }[];
}[];
export type PartOfDay = "morning" | "afternoon" | "evening" | "night";
// Plays or milliseconds, following the stat measurement setting
export type BestOfPartOfDayResponse<T> = {
  part: PartOfDay;
  total: number;
  items: { total: number; item: T }[];
}[];

export type LongestSessionsResponse = {
  // From the first play's start to the end of the last one, in ms
  sessionLength: number;
  plays: TrackInfo[];
  full_tracks: Record<string, Track>;
  full_albums: Record<string, Album>;
}[];

// One version of a song in the ISRC merge preview, plays of all users
export interface IsrcMergeTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  albumImages: SpotifyImage[];
  plays: number;
}

export interface IsrcMergeState {
  job: {
    rateLimitedUntil?: string;
    budgetWait?: boolean;
    stoppedReason?: "reauth" | "user-missing" | "paused" | "not-started";
    applying: boolean;
    lastApply?: { at: string; tracksMerged: number; listensRepointed: number };
  } | null;
  progress: {
    checked: number;
    found: number;
    none: number;
    remaining: number;
    songs: number;
    songsWithIsrc: number;
  };
  // Songs the daily request budget lets the lookups check in a day
  perDay: number;
  plan: {
    groups: {
      isrc: string;
      primary: IsrcMergeTrack;
      secondaries: IsrcMergeTrack[];
    }[];
    tracksToMerge: number;
    listensToRepoint: number;
    isrcsToStore: number;
  };
  importRunning: boolean;
}

export type SpotifyBlock = { until: string; kind: "ban" | "quota" };
export type UsageSource =
  | "polling"
  | "import"
  | "isrc"
  | "albums"
  | "auth"
  | "other";
type UsageCell = { value: number; usual: number | null };
type UsageBar = { total: number; limited: number };

// A ban, a quota block, or nearby short 429s of one endpoint ("retried")
export interface SpotifyLimitEvent {
  _id: string;
  at: string;
  lastAt: string;
  kind: "ban" | "quota" | "retried";
  source: UsageSource;
  endpoint: string;
  count: number;
  // 429s whose retries ran out, pausing their job
  gaveUp: number;
  until?: string;
  retryAfter: string | null;
  body: string;
  // Whole hours: the 24 before and the current one
  requests24h: Partial<Record<UsageSource, number>>;
  // Since the previous ban ended, null without one
  sinceBan: number | null;
}

export interface SpotifyUsageResponse {
  // The zone the days were grouped in
  timeZone: string;
  verdict: "fine" | "watch" | "blocked";
  block: SpotifyBlock | null;
  retried24h: number;
  errors24h: number;
  bans7d: number;
  counted: boolean;
  lastHour: UsageCell;
  last24h: UsageCell;
  last7d: UsageCell;
  limited7d: number;
  lastLimitedAt: number | null;
  sources7d: Partial<Record<UsageSource, number>>;
  hourly: (UsageBar & { hour: number })[];
  daily: (UsageBar & { day: string })[];
  weekly: (UsageBar & { from: string; to: string })[];
  // Requests of the last 24 hours (and the current hour) against the budget
  budget: { budget: number; used: number; background: number };
  // The latest first
  limits: SpotifyLimitEvent[];
}

export type DiscoveriesResponse = {
  plays: number;
  // First listen ever, and the song it was
  first: string;
  firstTrack: Pick<Track, "id" | "name"> | null;
  artist: Pick<Artist, "id" | "name" | "images">;
}[];

// Songs or artists first heard in the period and still played a month
// later. months: months of the period with plays
export type SongDiscoveriesResponse = {
  track: ShortTrack;
  plays: number;
  first: string;
  months: number;
}[];

export type ArtistDiscoveriesResponse = {
  artist: Pick<Artist, "id" | "name" | "images">;
  plays: number;
  first: string;
  months: number;
}[];

export type TrackStatsResponse = {
  track: Track;
  artists: Artist[];
  album: Album;
  listenedOn: { count: number; album: Album }[];
  firstLast: { first: TrackInfo; last: TrackInfo };
  recentHistory: TrackInfo[];
  // The song's earliest release
  release: ReleaseInfo;
  total: { count: number };
};

export type AlbumStatsResponse = {
  album: Album;
  artists: Artist[];
  release: ReleaseInfo;
  // Plays of each song from this album only
  tracks: { track: Track; count: number }[];
  firstLast: {
    first: TrackInfo & { track: Track };
    last: TrackInfo & { track: Track };
  };
  // Plays of the album's songs from other releases, per song and release
  elsewhere: {
    trackId: string;
    count: number;
    album: Pick<Album, "id" | "name" | "album_type">;
  }[];
  // The album's songs only ever played from other releases
  onlyElsewhere: Track[];
};

// The item's place in the user's all-time chart (index 0 is first) and its
// neighbours there, in chart order
export type RankResponse = {
  index: number;
  isMax: boolean;
  isMin: boolean;
  results: { id: string; count: number }[];
};

export const api = {
  publicToken: null as string | null,

  version: () => get<{ update: boolean; version: string }>("/version"),
  logout: () => axios.post("/logout"),

  me: () =>
    get<
      | {
          status: true;
          user: User;
          spotifyBlock: SpotifyBlock | null;
          christmasMusic: boolean;
        }
      | { status: false }
    >("/me"),
  sme: () => get<SpotifyMe>("/oauth/spotify/me"),
  globalPreferences: () => get<GlobalPreferences>("/global/preferences"),
  rename: (newName: string) => put("/rename", { newName }),
  getAccounts: () => get<AdminAccount[]>("/accounts"),
  setAdmin: (id: string, status: boolean) => put(`/admin/${id}`, { status }),
  deleteUser: (id: string) => delet(`/account/${id}`),
  isrcMerge: () => get<IsrcMergeState>("/isrc-merge"),
  spotifyUsage: () => get<SpotifyUsageResponse>("/global/spotify-usage"),
  startIsrcMerge: () => post("/isrc-merge/start"),
  pauseIsrcMerge: () => post("/isrc-merge/pause"),
  applyIsrcMerge: (groups?: { isrc: string; trackIds: string[] }[]) =>
    post("/isrc-merge/apply", groups !== undefined ? { groups } : {}),
  setGlobalPreferences: (preferences: Partial<GlobalPreferences>) =>
    post<GlobalPreferences>("/global/preferences", preferences),
  play: (id: string) => axios.post("/spotify/play", { id }),
  // No start and end: all listens. type and id: only the listens of one
  // artist, album or song; month ("2024-03") keeps that month in the stats
  // timezone, like the timeline
  getTracks: (
    start: Date | undefined,
    end: Date | undefined,
    number: number,
    offset: number,
    type?: ItemType,
    id?: string,
    month?: string,
  ) =>
    get<TrackInfoWithFullArtistAlbum[]>("/spotify/gethistory", {
      number,
      offset,
      start,
      end,
      type,
      id,
      month,
    }),
  getRemovedListens: (number: number, offset: number) =>
    get<TrackInfoWithFullArtistAlbum[]>("/spotify/removed-listens", {
      number,
      offset,
    }),
  getRemovedListensCount: () =>
    get<{ count: number }>("/spotify/removed-listens/count"),
  // Every stat can change, so no cached answer is shown again
  removeListens: (ids: string[]) =>
    post("/spotify/listens/remove", { ids }).finally(() => cache.clear()),
  restoreListens: (ids: string[]) =>
    post("/spotify/listens/restore", { ids }).finally(() => cache.clear()),
  restoreAllListens: () =>
    post<{ restored: number }>("/spotify/listens/restore-all").finally(() =>
      cache.clear(),
    ),
  mostListened: (start: Date, end: Date, timeSplit: Timesplit) =>
    get<{ tracks: TrackWithAlbum[]; counts: number[] }[]>(
      "/spotify/most_listened",
      { start, end, timeSplit },
    ),
  songsPer: (start: Date, end: Date, timeSplit: Timesplit) =>
    get<
      {
        _id: DateId | null;
        // Plays
        count: number;
        differents: number;
        differentArtists: number;
      }[]
    >("/spotify/songs_per", { start, end, timeSplit }),
  timePer: (start: Date, end: Date, timeSplit: Timesplit) =>
    get<{ count: number; _id: DateId | null }[]>("/spotify/time_per", {
      start,
      end,
      timeSplit,
    }),
  setSetting: (settingName: keyof User["settings"], settingValue: any) =>
    axios.post("/settings", { [settingName]: settingValue }),
  timePerHourOfDay: (start: Date, end: Date) =>
    get<
      {
        // _id is the hour of the day
        _id: number;
        count: number;
      }[]
    >("/spotify/time_per_hour_of_day", { start, end }),
  getAlbums: (ids: string[]) => get<Album[]>(`/album/${ids.join(",")}`),
  getAlbumStats: (id: string) =>
    get<AlbumStatsResponse | { code: "NEVER_LISTENED" }>(`/album/${id}/stats`),
  getAlbumRank: (id: string) => get<RankResponse>(`/album/${id}/rank`),
  getArtists: (ids: string[]) => get<Artist[]>(`/artist/${ids.join(",")}`),
  getOverview: (start: Date, end: Date) =>
    get<OverviewResponse>("/spotify/overview", { start, end }),
  getCalendar: (start: Date, end: Date) =>
    get<CalendarResponse>("/spotify/calendar", { start, end }),
  getTaste: (start: Date, end: Date) =>
    get<TasteResponse>("/spotify/taste", { start, end }),
  getArtistShares: (start: Date, end: Date, timeSplit: Timesplit) =>
    get<ArtistSharesResponse>("/spotify/taste/artist_shares", {
      start,
      end,
      timeSplit,
    }),
  getReleaseYearsPer: (start: Date, end: Date, timeSplit: Timesplit) =>
    get<ReleaseYearsPerResponse>("/spotify/taste/release_years_per", {
      start,
      end,
      timeSplit,
    }),
  // nb: items per part of the day
  getBestOfPartOfDay: <T extends "artists" | "tracks">(
    start: Date,
    end: Date,
    type: T,
    nb: number,
  ) =>
    get<
      BestOfPartOfDayResponse<T extends "artists" ? ShortArtist : ShortTrack>
    >("/spotify/top/part-of-day", { start, end, type, nb }),
  getGenres: (start: Date, end: Date, nb: number) =>
    get<GenresResponse>("/spotify/genres", { start, end, nb }),
  getDiscoveries: (start: Date, end: Date, nb: number) =>
    get<DiscoveriesResponse>("/spotify/discoveries", { start, end, nb }),
  getArtistDiscoveries: (start: Date, end: Date, nb: number) =>
    get<ArtistDiscoveriesResponse>("/spotify/discoveries/artists", {
      start,
      end,
      nb,
    }),
  getSongDiscoveries: (start: Date, end: Date, nb: number) =>
    get<SongDiscoveriesResponse>("/spotify/discoveries/songs", {
      start,
      end,
      nb,
    }),
  // nb: rows of knownArtistTracks and comebacks
  // Songs and albums released from `from` to `to` (inclusive "YYYY-MM-DD",
  // the period's days when left out) and played in the period
  getReleases: (
    start: Date,
    end: Date,
    nb: number,
    from?: string,
    to?: string,
  ) => get<ReleasesResponse>("/spotify/releases", { start, end, nb, from, to }),
  getOldNewToYou: (start: Date, end: Date, nb: number) =>
    get<OldNewSong[]>("/spotify/releases/old-new-to-you", { start, end, nb }),
  getFastestArtists: (nb: number) =>
    get<FastestArtist[]>("/spotify/releases/fastest-artists", { nb }),
  getDiscoveryOverview: (start: Date, end: Date, nb: number) =>
    get<DiscoveryOverviewResponse>("/spotify/discoveries/overview", {
      start,
      end,
      nb,
    }),
  // Songs that hooked the listener or came back in the period, strongest
  // first; hooksOnly: without the comebacks
  getHookedSongs: (start: Date, end: Date, nb: number, hooksOnly = false) =>
    get<HookedSong[]>("/spotify/hooks", { start, end, nb, hooksOnly }),
  getHookSummary: (start: Date, end: Date, step: "month" | "year") =>
    get<HookSummaryResponse>("/spotify/hooks/summary", { start, end, step }),
  // nb: hooks per year
  getHooksPerYear: (nb: number) =>
    get<HooksPerYearResponse>("/spotify/hooks/years", { nb }),
  getSongPhases: (id: string) =>
    get<{ song: ItemPhases | null }>("/spotify/hooks/song", { id }),
  // Artists the listener dove into or came back to in the period
  getHookedArtists: (start: Date, end: Date, nb: number) =>
    get<HookedArtist[]>("/spotify/hooks/artists", { start, end, nb }),
  getArtistPhases: (id: string) =>
    get<{ artist: ItemPhases | null }>("/spotify/hooks/artist", { id }),
  getNewPlaysPer: (start: Date, end: Date, timeSplit: Timesplit) =>
    get<NewPlaysPerResponse>("/spotify/discoveries/per", {
      start,
      end,
      timeSplit,
    }),
  // nb: songs and artists each
  getForgotten: (days: number, nb: number) =>
    get<ForgottenResponse>("/spotify/story/forgotten", { days, nb }),
  getEras: () => get<ErasResponse>("/spotify/story/eras"),
  getLoyal: (nb: number) => get<LoyalResponse>("/spotify/story/loyal", { nb }),
  getOnThisDay: () => get<OnThisDayResponse>("/spotify/on-this-day"),
  getTimeline: (type: ItemType, id: string) =>
    get<TimelineResponse | { code: "NEVER_LISTENED" }>("/spotify/timeline", {
      type,
      id,
    }),
  // nb: rows of the songs and albums lists
  getArtistStats: (id: string, nb?: number) =>
    get<ArtistStatsResponse | { code: "NEVER_LISTENED" }>(
      `/artist/${id}/stats`,
      { nb },
    ),
  getArtistRank: (id: string) => get<RankResponse>(`/artist/${id}/rank`),
  search: (str: string) =>
    get<{
      artists: Artist[];
      tracks: TrackWithFullArtistAlbum[];
      albums: AlbumWithFullArtist[];
    }>(`/search/${encodeURIComponent(str)}`),
  getBestSongs: (
    start: Date,
    end: Date,
    nb: number,
    offset: number,
    sort?: User["settings"]["metricUsed"],
  ) =>
    get<
      {
        count: number;
        duration_ms: number;
        total_count: number;
        total_duration_ms: number;
        album: Album;
        artist: Artist;
        track: Track;
        track_artists: Artist[];
      }[]
    >("/spotify/top/songs", { start, end, nb, offset, sort }),
  getBestArtists: (
    start: Date,
    end: Date,
    nb: number,
    offset: number,
    sort?: User["settings"]["metricUsed"],
  ) =>
    get<
      {
        count: number;
        duration_ms: number;
        total_count: number;
        total_duration_ms: number;
        artist: Artist;
        differents: number;
      }[]
    >("/spotify/top/artists", { start, end, nb, offset, sort }),
  getBestAlbums: (
    start: Date,
    end: Date,
    nb: number,
    offset: number,
    sort?: User["settings"]["metricUsed"],
  ) =>
    get<
      {
        count: number;
        duration_ms: number;
        total_count: number;
        total_duration_ms: number;
        artist: Artist;
        album: Album;
        album_artists: Artist[];
      }[]
    >("/spotify/top/albums", { start, end, nb, offset, sort }),
  // The IDs of the top items in order, without the items themselves
  getRanks: (
    start: Date,
    end: Date,
    type: "track" | "artist" | "album",
    nb: number,
  ) => get<string[]>("/spotify/top/ranks", { start, end, type, nb }),
  getImports: () => get<ImporterState[]>("/imports"),
  doImportPrivacy: (files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("imports", file);
    });
    return axios.post("/import/privacy", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  doImportFullPrivacy: (files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("imports", file);
    });
    return axios.post("/import/full-privacy", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  retryImport: (existingStateId: string) =>
    post("/import/retry", { existingStateId }),
  cleanupImport: (id: string) => delet(`/import/clean/${id}`),
  pauseImport: (id: string) => post(`/import/pause/${id}`),
  collaborativeBestSongs: (
    ids: string[],
    start: Date,
    end: Date,
    mode: CollaborativeMode,
  ) =>
    get<
      ({ track: Track; album: Album; artist: Artist } & Record<
        string,
        number
      >)[]
    >("/spotify/collaborative/top/songs", { otherIds: ids, start, end, mode }),
  collaborativeBestAlbums: (
    ids: string[],
    start: Date,
    end: Date,
    mode: CollaborativeMode,
  ) =>
    get<({ album: Album; artist: Artist } & Record<string, number>)[]>(
      "/spotify/collaborative/top/albums",
      { otherIds: ids, start, end, mode },
    ),
  collaborativeBestArtists: (
    ids: string[],
    start: Date,
    end: Date,
    mode: CollaborativeMode,
  ) =>
    get<({ artist: Artist } & Record<string, number>)[]>(
      "/spotify/collaborative/top/artists",
      { otherIds: ids, start, end, mode },
    ),
  generatePublicToken: () => post<string>("/generate-public-token"),
  deletePublicToken: () => post<string>("/delete-public-token"),
  getPlaylists: () => get<Playlist[]>("/spotify/playlists"),
  addToPlaylist: (
    id: string | undefined,
    name: string | undefined,
    context: PlaylistContext,
  ) => post("/spotify/playlist/create", { playlistId: id, name, ...context }),
  getTrackDetails: (ids: string[]) => get<Track[]>(`/track/${ids.join(",")}`),
  getTrackStats: (id: string) =>
    get<TrackStatsResponse | { code: "NEVER_LISTENED" }>(`/track/${id}/stats`),
  getTrackRank: (id: string) => get<RankResponse>(`/track/${id}/rank`),
  blacklistArtist: (artistId: string) => post(`/artist/blacklist/${artistId}`),
  unblacklistArtist: (artistId: string) =>
    post(`/artist/unblacklist/${artistId}`),
  getLongestSessions: (start: Date, end: Date, nb: number) =>
    get<LongestSessionsResponse>("/spotify/top/sessions", { start, end, nb }),
};

export const DEFAULT_ITEMS_TO_LOAD = 20;
