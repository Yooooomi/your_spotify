import { Button } from "@mui/material";
import clsx from "clsx";
import { endOfMonth, startOfMonth } from "date-fns";
import { useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";

import InlineAlbum from "../../components/InlineAlbum";
import InlineArtist from "../../components/InlineArtist";
import InlineTrack from "../../components/InlineTrack";
import ItemRow, { ArtistNames, RowsSkeleton } from "../../components/ItemRow";
import { NB_SHOWN, seeAll } from "../../components/ListPage";
import PageHero from "../../components/PageHero";
import {
  countsNote,
  releaseAlbumRow,
  releaseEmpty,
  releaseSongRow,
} from "../../components/ReleaseRows";
import Section, { ChartSkeleton } from "../../components/Section";
import StatStrip, {
  formatDelta,
  newOf,
  Stat,
} from "../../components/StatStrip";
import Text from "../../components/Text";
import ChartTooltip from "../../components/Tooltip";
import { api } from "../../services/apis/api";
import { DateFormatter, fromDay } from "../../services/date";
import { useAPI } from "../../services/hooks/hooks";
import { useCoverColor } from "../../services/hooks/useCoverColor";
import { useOpenPeriod } from "../../services/hooks/useOpenPeriod";
import { alertMessage } from "../../services/redux/modules/message/reducer";
import { selectUser } from "../../services/redux/modules/user/selector";
import { useAppDispatch } from "../../services/redux/tools";
import { formatHours, getPercentMore, msToMinutes } from "../../services/stats";
import { medianYear, musicalAge } from "../../services/taste";
import { getAtLeastImage, plural } from "../../services/tools";
import { listeningTraits } from "../../services/traits";
import { SpotifyImage, Timesplit } from "../../services/types";
import { HOOKED_TABS } from "../Discoveries/Hooked";
import Letter, { letterText, Paragraph } from "./Letter";
import { DROPPED_FROM, droppedOut, NB_TOP, RANKED, withMoves } from "./movers";
import { renderRecapImage, shareRecapImage } from "./recapImage";
import {
  artistDiscoveryRow,
  artistMoveRow,
  Count,
  KIND_TABS,
  discoveryInfo,
  DroppedLine,
  HOOKED_INFO,
  diveYearRow,
  DIVES_INFO,
  hookYearRow,
  movesInfo,
  songDiscoveryRow,
  songMoveRow,
} from "./rows";
import { useRecapYear, YearSelect } from "./year";

import s from "./index.module.css";

// Top 5 shown, the rest in the Charts pages
const NB_TOP_SHOWN = 5;
// The top shown with its movement since the previous year
const NB_MOVES = 10;

// Numbers inside a short answer in the mono face, like "159 days"
const withNums = (text: string) =>
  text.split(/(\d[\d,.]*)/).map((part, index) =>
    index % 2 ? (
      <span key={index} className="num">
        {part}
      </span>
    ) : (
      part
    ),
  );

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

export default function Recap() {
  const user = useSelector(selectUser);
  const openPeriod = useOpenPeriod();
  const dispatch = useAppDispatch();
  const [sharing, setSharing] = useState(false);
  const [discoveryTab, setDiscoveryTab] = useState("artists");
  const [hookedTab, setHookedTab] = useState("songs");

  const yearState = useRecapYear();
  const { year, range } = yearState;
  const { start, end, previousStart, previousEnd } = range;

  const overview = useAPI(api.getOverview, start, end);
  const previous = useAPI(api.getOverview, previousStart, previousEnd);
  const artists = useAPI(api.getBestArtists, start, end, NB_TOP, 0);
  const previousArtists = useAPI(
    api.getBestArtists,
    previousStart,
    previousEnd,
    NB_TOP,
    0,
  );
  const previousArtistRanks = useAPI(
    api.getRanks,
    previousStart,
    previousEnd,
    "artist",
    RANKED,
  );
  const songs = useAPI(api.getBestSongs, start, end, NB_TOP, 0);
  const previousSongs = useAPI(
    api.getBestSongs,
    previousStart,
    previousEnd,
    NB_TOP,
    0,
  );
  const previousSongRanks = useAPI(
    api.getRanks,
    previousStart,
    previousEnd,
    "track",
    RANKED,
  );
  const albums = useAPI(api.getBestAlbums, start, end, NB_TOP_SHOWN, 0);
  const months = useAPI(api.timePer, start, end, Timesplit.month);
  const discoveries = useAPI(
    api.getArtistDiscoveries,
    start,
    end,
    NB_SHOWN + 1,
  );
  const hooked = useAPI(api.getHookedSongs, start, end, NB_SHOWN + 1);
  const dives = useAPI(api.getHookedArtists, start, end, NB_SHOWN + 1);
  const songDiscoveries = useAPI(
    api.getSongDiscoveries,
    start,
    end,
    NB_SHOWN + 1,
  );
  const taste = useAPI(api.getTaste, start, end);
  // The whole year's releases, even while the year is still running
  const releases = useAPI(
    api.getReleases,
    start,
    end,
    NB_SHOWN + 1,
    `${year}-01-01`,
    `${year}-12-31`,
  );
  const genres = useAPI(api.getGenres, start, end, 1);

  const topArtist = artists?.[0];
  const topSong = songs?.[0];
  const topAlbum = albums?.[0];
  // The hero's colour, for the share image. PageHero reads the same smallest
  // image, so this is the same cached colour.
  const heroImages = topArtist?.artist.images;
  const color = useCoverColor(heroImages?.[heroImages.length - 1]?.url);

  if (!user) {
    return null;
  }

  const previousYear = year - 1;
  const than = range.soFar
    ? `in the same days of ${previousYear}`
    : `in ${previousYear}`;
  const hasPrevious = !!previous && previous.plays > 0;
  const median = taste ? medianYear(taste.years) : undefined;
  const age = median === undefined ? undefined : musicalAge(median, year);
  const topGenre = genres?.genres[0];
  const yearTitle = range.soFar ? `${year} so far` : `${year}`;

  const change = (old: number, now: number) => {
    const percent = getPercentMore(old, now);
    if (percent === 0) {
      return `as much as ${than}`;
    }
    return `${Math.abs(percent)}% ${percent > 0 ? "more" : "less"} than ${than}`;
  };
  const hours = overview
    ? Math.round(overview.durationMs / 3_600_000).toLocaleString()
    : "";
  const minutes = overview
    ? msToMinutes(overview.durationMs).toLocaleString()
    : "";
  const durationChange =
    overview && hasPrevious && previous
      ? change(previous.durationMs, overview.durationMs)
      : undefined;

  const traits =
    overview && previous
      ? listeningTraits(
          overview,
          hasPrevious ? previous : null,
          (cell) => cell.durationMs,
          { than, wholeHistory: false },
        )
      : undefined;
  const timeOfDay = traits?.[0];

  // The hour of the day with the most listening
  const perHour = Array.from(Array(24).keys()).map((hour) => ({
    hour,
    durationMs:
      overview?.heatmap
        .filter((cell) => cell.hour === hour)
        .reduce((sum, cell) => sum + cell.durationMs, 0) ?? 0,
  }));
  const goldenHour = perHour.reduce((a, b) =>
    b.durationMs > a.durationMs ? b : a,
  );
  const longest = overview?.streaks.longest;
  const busiest = overview?.busiestDay;

  // The year in short, under the numbers
  const answers: Stat[] = [];
  if (timeOfDay) {
    answers.push({
      label: "Time of day",
      value: timeOfDay.title,
      note: timeOfDay.short ?? timeOfDay.text,
    });
  }
  if (median !== undefined && age !== undefined) {
    answers.push({
      label: "Musical age",
      value: withNums(plural(age, "year")),
      note: `half from ${median} or earlier`,
    });
  }
  if (topGenre && genres) {
    answers.push({
      label: "Top genre",
      value: topGenre.genre,
      note: `${Math.round((topGenre.plays / genres.totalPlays) * 100)}% of your plays`,
    });
  }
  if (longest) {
    answers.push({
      label: "Longest streak",
      value: withNums(plural(longest.days, "day")),
      note: `from ${DateFormatter.toDayMonth(fromDay(longest.start))}`,
    });
  }
  if (busiest) {
    const day = fromDay(busiest.date);
    answers.push({
      label: "Busiest day",
      value: withNums(DateFormatter.toDayMonth(day)),
      note: `${DateFormatter.fromIsoWeekdayLong(day.getDay() || 7)}, ${formatHours(busiest.durationMs)}`,
    });
  }
  if (overview && overview.durationMs > 0) {
    answers.push({
      label: "Golden hour",
      value: withNums(DateFormatter.fromNumberToHour(goldenHour.hour)),
      note: `${Math.round((goldenHour.durationMs / overview.durationMs) * 100)}% of your listening time`,
    });
  }
  const answersReady = !!overview && !!traits && !!taste && !!genres;

  const share = async () => {
    if (!overview) {
      return;
    }
    setSharing(true);
    try {
      // Minutes like Wrapped, with the change under them
      const percent =
        hasPrevious && previous
          ? getPercentMore(previous.durationMs, overview.durationMs)
          : undefined;
      const facts = [
        {
          value: `${minutes} minutes`,
          label:
            percent === undefined
              ? "listened"
              : `${percent > 0 ? "+" : percent < 0 ? "−" : ""}${Math.abs(percent)}% vs ${previousYear}`,
        },
        topAlbum && {
          value: topAlbum.album.name,
          label: "top album",
          image: imageOf(topAlbum.album.images, 120),
        },
        timeOfDay && {
          value: timeOfDay.title,
          label: timeOfDay.short ?? "time of day",
        },
        longest && {
          value: plural(longest.days, "day"),
          label: "longest streak",
        },
        topGenre && { value: topGenre.genre, label: "top genre" },
        age !== undefined && {
          value: plural(age, "year"),
          label: "musical age",
        },
      ].filter((fact) => !!fact);
      const blob = await renderRecapImage({
        title: yearTitle,
        color,
        artists: (artists ?? [])
          .slice(0, 5)
          .map((a, index) => ({
            name: a.artist.name,
            image:
              index === 0 ? imageOf(a.artist.images, PICTURE_PX) : undefined,
          })),
        songs: (songs ?? [])
          .slice(0, 5)
          .map((song, index) => ({
            name: song.track.name,
            image:
              index === 0 ? imageOf(song.album.images, PICTURE_PX) : undefined,
          })),
        facts,
      });
      await shareRecapImage(blob, year);
    } catch (error) {
      console.error(error);
      dispatch(
        alertMessage({
          level: "error",
          message: "Could not create the image, try again",
        }),
      );
    }
    setSharing(false);
  };

  const shareButton = overview && overview.plays > 0 && (
    <Button
      color="inherit"
      size="small"
      disabled={sharing || !songs || !artists || !albums || !answersReady}
      onClick={() => {
        share().catch(console.error);
      }}>
      Share image
    </Button>
  );

  const hero = (
    <PageHero
      title={`Recap ${year}`}
      hideInterval
      images={topArtist?.artist.images}
      round
      name={
        topArtist && (
          <Link to={`/artist/${topArtist.artist.id}`}>
            {topArtist.artist.name}
          </Link>
        )
      }
      nameText={topArtist?.artist.name}
      meta={
        topArtist && (
          <>
            {range.soFar
              ? `Your top artist of ${year} so far`
              : `Your top artist of ${year}`}{" "}
            · <span className="num">{topArtist.count.toLocaleString()}</span>{" "}
            plays
          </>
        )
      }
      empty={
        overview?.plays === 0
          ? `You did not listen to anything in ${year}.`
          : undefined
      }
      actions={
        <div className={s.actions}>
          {shareButton}
          <YearSelect {...yearState} />
        </div>
      }
    />
  );

  if (overview && overview.plays === 0) {
    return hero;
  }

  // Deltas against the previous year, none without listens then
  const stat = (
    label: string,
    pick: (o: NonNullable<typeof overview>) => number,
    format = (v: number) => v.toLocaleString(),
  ) => ({
    label,
    value: overview ? format(pick(overview)) : "—",
    delta:
      overview && hasPrevious && previous
        ? formatDelta(pick(previous), pick(overview))
        : null,
    note:
      overview && hasPrevious ? `vs ${than.replace(/^in /, "")}` : undefined,
  });

  const monthData = Array.from(Array(12).keys())
    .map((index) => {
      const ms = months?.find((m) => m._id?.month === index + 1)?.count ?? 0;
      return { x: index + 1, y: ms / 3_600_000, ms };
    })
    .filter((month) => new Date(year, month.x - 1, 1) <= end);
  const peak = monthData.reduce(
    (best, month) => (month.y > best.y ? month : best),
    monthData[0]!,
  );
  const monthName = (month: number) =>
    DateFormatter.toMonthString(new Date(year, month - 1, 1));

  const artistMoves =
    artists && previousArtistRanks && hasPrevious
      ? withMoves(
          artists.slice(0, NB_MOVES),
          previousArtistRanks,
          (a) => a.artist.id,
        )
      : undefined;
  const songMoves =
    songs && previousSongRanks && hasPrevious
      ? withMoves(
          songs.slice(0, NB_MOVES),
          previousSongRanks,
          (a) => a.track.id,
        )
      : undefined;
  const droppedTitle = `Were in your ${previousYear} top ${DROPPED_FROM}, now out of your top ${NB_TOP}`;

  // The closing text, each sentence only when its numbers are there
  const paragraphs: Paragraph[] = [];
  if (overview) {
    const first: Paragraph = [
      [
        "You listened for ",
        { num: hours, tint: true },
        hours === "1" ? " hour" : " hours",
        durationChange ? `, ${durationChange}.` : ".",
      ],
    ];
    if (topArtist) {
      first.push([
        { name: topArtist.artist.name },
        " was your top artist with ",
        { num: topArtist.count.toLocaleString() },
        topArtist.count === 1 ? " play" : " plays",
        // Neutral words: the top can be ranked by time, not plays
        ...(topSong
          ? [", and ", { name: topSong.track.name }, " your top song."]
          : ["."]),
      ]);
    }
    if (topAlbum) {
      first.push(["Your top album was ", { name: topAlbum.album.name }, "."]);
    }
    paragraphs.push(first);

    const second: Paragraph = [];
    if (timeOfDay) {
      second.push(
        timeOfDay.part
          ? [
              `You were ${article(timeOfDay.title)} `,
              { tint: timeOfDay.title.toLowerCase() },
              ` (${timeOfDay.short}).`,
            ]
          : [timeOfDay.text],
      );
    }
    if (overview.newArtists > 0) {
      const best = discoveries?.[0];
      second.push([
        { num: overview.newArtists.toLocaleString() },
        overview.newArtists === 1
          ? " artist was new to you"
          : " artists were new to you",
        ...(best
          ? [", and ", { name: best.artist.name }, " stuck the most."]
          : ["."]),
      ]);
    }
    const topRelease = releases?.songs[0];
    if (topRelease) {
      const { firstWeek } = releases.counts;
      second.push([
        `Your top song released in ${year} was `,
        { name: topRelease.track.name },
        ...(firstWeek > 0
          ? [
              ", and you played ",
              { num: firstWeek.toLocaleString() },
              firstWeek === 1
                ? " release in its first week."
                : " releases in their first week.",
            ]
          : ["."]),
      ]);
    }
    if (longest && longest.days > 1) {
      second.push([
        "Your longest streak ran for ",
        { num: longest.days.toLocaleString(), tint: true },
        ` days in a row, from ${DateFormatter.toDayMonth(fromDay(longest.start))} to ${DateFormatter.toDayMonth(fromDay(longest.end))}.`,
      ]);
    }
    if (median !== undefined && taste) {
      // The median only counts plays whose release year is known
      const dated = taste.years.reduce((sum, y) => sum + y.plays, 0);
      second.push([
        dated < overview.plays
          ? "Half of your plays with a known release year were of music released in "
          : "Half of your plays were of music released in ",
        { num: String(median) },
        " or before",
        ...(topGenre
          ? [", and ", { name: topGenre.genre }, " was your top genre."]
          : ["."]),
      ]);
    }
    if (second.length > 0) {
      paragraphs.push(second);
    }
  }
  const letterTitle = `Your ${yearTitle}`;
  const copyLetter = async () => {
    try {
      await navigator.clipboard.writeText(letterText(letterTitle, paragraphs));
      dispatch(alertMessage({ level: "success", message: "Text copied" }));
    } catch {
      dispatch(
        alertMessage({ level: "error", message: "Could not copy the text" }),
      );
    }
  };

  return (
    <div>
      {hero}
      <StatStrip
        stats={[
          {
            ...stat("Time listened", (o) => o.durationMs, formatHours),
            // Minutes too, to compare with Wrapped
            extra: overview && `${minutes} min`,
          },
          stat("Plays", (o) => o.plays),
          {
            ...stat("Artists", (o) => o.artists),
            extra: newOf(overview?.newArtists, overview?.artists),
          },
          {
            ...stat("Songs", (o) => o.tracks),
            extra: newOf(overview?.newTracks, overview?.tracks),
          },
        ]}
      />
      {answersReady && answers.length > 0 && (
        <StatStrip words stats={answers} />
      )}
      <div className={s.tops}>
        <Section
          title="Top songs"
          link={{
            to: "/top/songs",
            label: "See all",
            onClick: () => openPeriod(start, end, "/top/songs"),
          }}>
          {songs ? (
            songs
              .slice(0, NB_TOP_SHOWN)
              .map((item, index) => (
                <ItemRow
                  key={item.track.id}
                  rank={index + 1}
                  image={item.album.images}
                  play={item.track}
                  title={
                    <InlineTrack
                      track={item.track}
                      size="normal"
                      className={s.oneLine}
                    />
                  }
                  subtitle={<ArtistNames artists={item.track_artists} />}
                  right={<Count n={item.count} />}
                />
              ))
          ) : (
            <RowsSkeleton />
          )}
        </Section>
        <Section
          title="Top artists"
          link={{
            to: "/top/artists",
            label: "See all",
            onClick: () => openPeriod(start, end, "/top/artists"),
          }}>
          {artists ? (
            artists
              .slice(0, NB_TOP_SHOWN)
              .map((item, index) => (
                <ItemRow
                  key={item.artist.id}
                  rank={index + 1}
                  image={item.artist.images}
                  round
                  title={<InlineArtist artist={item.artist} size="normal" />}
                  right={<Count n={item.count} />}
                />
              ))
          ) : (
            <RowsSkeleton />
          )}
        </Section>
        <Section
          title="Top albums"
          link={{
            to: "/top/albums",
            label: "See all",
            onClick: () => openPeriod(start, end, "/top/albums"),
          }}>
          {albums ? (
            albums.map((item, index) => (
              <ItemRow
                key={item.album.id}
                rank={index + 1}
                image={item.album.images}
                title={
                  <InlineAlbum
                    album={item.album}
                    size="normal"
                    className={s.oneLine}
                  />
                }
                subtitle={<ArtistNames artists={item.album_artists} />}
                right={<Count n={item.count} />}
              />
            ))
          ) : (
            <RowsSkeleton />
          )}
        </Section>
      </div>
      <div className={s.sections}>
        {months ? (
          <Section
            title="Hours per month"
            right={
              peak.y > 0 && (
                <Text size="normal" greyed>
                  Most in {monthName(peak.x)}
                </Text>
              )
            }>
            <div className={s.chart}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthData}>
                  <XAxis
                    dataKey="x"
                    tickFormatter={(x: number) => monthName(x).slice(0, 3)}
                    minTickGap={16}
                  />
                  <YAxis
                    width="auto"
                    allowDecimals={false}
                    tickFormatter={(v: number) => v.toLocaleString()}
                  />
                  <RTooltip
                    wrapperStyle={{ zIndex: 10 }}
                    content={
                      <ChartTooltip<typeof monthData>
                        title={({ x }) => `${monthName(x)} ${year}`}
                        value={(month) => (
                          <div>
                            {formatHours(month.ms)}
                            <br />
                            <span className={s.hint}>
                              Click to see your top songs of that month
                            </span>
                          </div>
                        )}
                      />
                    }
                  />
                  <Bar
                    dataKey="y"
                    maxBarSize={48}
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                    // The index recharts passes does not match the data
                    // index, the clicked bar's own data does
                    onClick={(bar) => {
                      const month = (bar.payload as (typeof monthData)[number])
                        ?.x;
                      if (month) {
                        const date = new Date(year, month - 1, 1);
                        openPeriod(
                          startOfMonth(date),
                          endOfMonth(date),
                          "/top/songs",
                        );
                      }
                    }}>
                    {monthData.map((month) => (
                      <Cell
                        key={month.x}
                        fill={
                          month.x === peak.x ? "var(--tint)" : "var(--tint-bar)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        ) : (
          <ChartSkeleton title="Hours per month" />
        )}
        {artistMoves &&
          songMoves &&
          artists &&
          songs &&
          previousArtists &&
          previousSongs && (
            <div className={clsx("ruled-columns", s.work, s.even)}>
              <Section
                title={`Top artists since ${previousYear}`}
                info={movesInfo(year, previousYear)}
                link={{
                  to: `/recap/changes?year=${year}&tab=artists`,
                  label: "See all",
                }}>
                {artistMoves.map(artistMoveRow(previousYear))}
                <DroppedLine
                  title={droppedTitle}
                  items={droppedOut(
                    previousArtists,
                    artists.map((a) => a.artist.id),
                    (a) => a.artist.id,
                  ).map(({ item, before }) => ({
                    before,
                    item: {
                      id: item.artist.id,
                      name: item.artist.name,
                      images: item.artist.images,
                      to: `/artist/${item.artist.id}`,
                      round: true,
                    },
                  }))}
                />
              </Section>
              <Section
                title={`Top songs since ${previousYear}`}
                info={movesInfo(year, previousYear)}
                link={{
                  to: `/recap/changes?year=${year}&tab=songs`,
                  label: "See all",
                }}>
                {songMoves.map(songMoveRow(previousYear))}
                <DroppedLine
                  title={droppedTitle}
                  items={droppedOut(
                    previousSongs,
                    songs.map((a) => a.track.id),
                    (a) => a.track.id,
                  ).map(({ item, before }) => ({
                    before,
                    item: {
                      id: item.track.id,
                      name: item.track.name,
                      images: item.album.images,
                      to: `/song/${item.track.id}`,
                    },
                  }))}
                />
              </Section>
            </div>
          )}
        <div className={clsx("ruled-columns", s.work, s.even)}>
          <Section
            title="Best discoveries"
            info={discoveryInfo(discoveryTab)}
            tabs={KIND_TABS}
            tab={discoveryTab}
            onTab={setDiscoveryTab}
            link={seeAll(
              discoveryTab === "songs" ? songDiscoveries : discoveries,
              `/recap/discoveries?year=${year}&tab=${discoveryTab}`,
            )}>
            {discoveryTab === "songs" ? (
              songDiscoveries ? (
                songDiscoveries.length > 0 ? (
                  songDiscoveries.slice(0, NB_SHOWN).map(songDiscoveryRow)
                ) : (
                  <Text size="normal" greyed>
                    No new song stayed with you this year.
                  </Text>
                )
              ) : (
                <RowsSkeleton />
              )
            ) : discoveries ? (
              discoveries.length > 0 ? (
                discoveries.slice(0, NB_SHOWN).map(artistDiscoveryRow)
              ) : (
                <Text size="normal" greyed>
                  No new artist stayed with you this year.
                </Text>
              )
            ) : (
              <RowsSkeleton />
            )}
          </Section>
          <Section
            title="Hooked this year"
            info={hookedTab === "songs" ? HOOKED_INFO : DIVES_INFO}
            tabs={HOOKED_TABS}
            tab={hookedTab}
            onTab={setHookedTab}
            link={seeAll(
              hookedTab === "songs" ? hooked : dives,
              `/recap/hooked?year=${year}&tab=${hookedTab}`,
            )}>
            {hookedTab === "songs" ? (
              hooked ? (
                hooked.length > 0 ? (
                  hooked.slice(0, NB_SHOWN).map(hookYearRow)
                ) : (
                  <Text size="normal" greyed>
                    No song hooked you this year.
                  </Text>
                )
              ) : (
                <RowsSkeleton />
              )
            ) : dives ? (
              dives.length > 0 ? (
                dives.slice(0, NB_SHOWN).map(diveYearRow)
              ) : (
                <Text size="normal" greyed>
                  You didn't dive into an artist this year.
                </Text>
              )
            ) : (
              <RowsSkeleton />
            )}
          </Section>
        </div>
        <div className={clsx("ruled-columns", s.work, s.even)}>
          <Section
            title={`Songs released in ${year}`}
            info={`Songs released in ${year} that you played this year, most played first. A song counts from its earliest version, often the single. Day one: first played on the release day`}
            link={seeAll(
              releases?.songs,
              `/recap/releases?year=${year}&tab=songs`,
            )}>
            {releases && releases.songCounts.releases > 0 && (
              <Text element="p" size="normal" greyed className={s.note}>
                {withNums(countsNote(releases.songCounts))}
              </Text>
            )}
            {releases ? (
              releases.songs.length > 0 ? (
                releases.songs.slice(0, NB_SHOWN).map(releaseSongRow)
              ) : (
                <Text size="normal" greyed>
                  {releaseEmpty("songs", `in ${year}`)}
                </Text>
              )
            ) : (
              <RowsSkeleton />
            )}
          </Section>
          <Section
            title={`Albums released in ${year}`}
            info={`Albums and singles released in ${year} that you played this year, most played first. Day one: first played on the release day`}
            link={seeAll(
              releases?.albums,
              `/recap/releases?year=${year}&tab=albums`,
            )}>
            {releases && releases.counts.releases > 0 && (
              <Text element="p" size="normal" greyed className={s.note}>
                {withNums(countsNote(releases.counts))}
              </Text>
            )}
            {releases ? (
              releases.albums.length > 0 ? (
                releases.albums.slice(0, NB_SHOWN).map(releaseAlbumRow)
              ) : (
                <Text size="normal" greyed>
                  {releaseEmpty("albums", `in ${year}`)}
                </Text>
              )
            ) : (
              <RowsSkeleton />
            )}
          </Section>
        </div>
      </div>
      {paragraphs.length > 0 && (
        <Letter
          title={letterTitle}
          paragraphs={paragraphs}
          covers={[
            topArtist && {
              label: "Top artist",
              images: topArtist.artist.images,
              to: `/artist/${topArtist.artist.id}`,
              round: true,
            },
            topSong && {
              label: "Top song",
              images: topSong.album.images,
              to: `/song/${topSong.track.id}`,
            },
            topAlbum && {
              label: "Top album",
              images: topAlbum.album.images,
              to: `/album/${topAlbum.album.id}`,
            },
          ].filter((cover) => !!cover)}
          onCopy={() => {
            copyLetter().catch(console.error);
          }}
          share={shareButton}
        />
      )}
    </div>
  );
}

// The share image draws the top artist and song 372px wide
const PICTURE_PX = 400;

const imageOf = (images: SpotifyImage[], size: number) =>
  images.length > 0 ? getAtLeastImage(images, size) : undefined;
