import clsx from "clsx";
import { useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";

import AddToPlaylist from "../../components/AddToPlaylist";
import { RowsSkeleton } from "../../components/ItemRow";
import { NB_SHOWN, seeAll } from "../../components/ListPage";
import PageHero from "../../components/PageHero";
import {
  countsNote,
  oldNewRow,
  ReleaseSection,
} from "../../components/ReleaseRows";
import Section from "../../components/Section";
import StatStrip from "../../components/StatStrip";
import Text from "../../components/Text";
import { api } from "../../services/apis/api";
import { DateFormatter } from "../../services/date";
import { useAPI } from "../../services/hooks/hooks";
import { selectRawIntervalDetail } from "../../services/redux/modules/user/selector";
import { percent } from "../../services/tools";
import ExploringOverTime from "./ExploringOverTime";
import Hooked from "./Hooked";
import {
  comebackRow,
  NEW_SONG_TABS,
  newArtistRow,
  newSongEmpty,
  newSongInfo,
  newSongList,
  newTrackRow,
  OLD_NEW_EMPTY,
  OLD_NEW_INFO,
  RELEASES_INFO,
} from "./rows";
import Stick from "./Stick";

import s from "./index.module.css";

export default function Discoveries() {
  const { interval } = useSelector(selectRawIntervalDetail);
  const [songTab, setSongTab] = useState<"new" | "known">("new");
  const overview = useAPI(
    api.getDiscoveryOverview,
    interval.start,
    interval.end,
    NB_SHOWN + 1,
  );
  const artists = useAPI(
    api.getDiscoveries,
    interval.start,
    interval.end,
    NB_SHOWN + 1,
  );
  const releases = useAPI(
    api.getReleases,
    interval.start,
    interval.end,
    NB_SHOWN + 1,
  );
  const oldNew = useAPI(
    api.getOldNewToYou,
    interval.start,
    interval.end,
    NB_SHOWN + 1,
  );

  const empty = overview?.plays === 0;
  // The most played new artist leads
  const lead = artists?.[0];
  const hero = (
    <PageHero
      title="Discoveries"
      images={lead?.artist.images}
      round
      name={
        lead && <Link to={`/artist/${lead.artist.id}`}>{lead.artist.name}</Link>
      }
      nameText={lead?.artist.name}
      meta={
        lead && (
          <>
            Your top discovery ·{" "}
            <span className="num">{lead.plays.toLocaleString()}</span> plays ·
            first heard {DateFormatter.toDayMonthYear(new Date(lead.first))}
            {lead.firstTrack && <> with {lead.firstTrack.name}</>}
          </>
        )
      }
      empty={
        empty
          ? "Nothing played in this period."
          : artists?.length === 0
            ? "No new artists in this period."
            : undefined
      }
    />
  );

  if (empty) {
    return hero;
  }

  // Every play of the period is of a song new in it: the period starts before
  // the first listen, there is nothing to compare with
  const wholeHistory = overview && overview.newTrackPlays === overview.plays;
  const newSongs = overview?.[newSongList[songTab]];

  const lists = [
    <Section
      key="artists"
      title="New artists"
      info="Artists you heard for the first time ever in this period, most played first"
      link={seeAll(artists, "/discoveries/new-artists")}>
      {artists ? (
        artists.length > 0 ? (
          artists.slice(0, NB_SHOWN).map(newArtistRow)
        ) : (
          <Text size="normal" greyed>
            No new artists in this period.
          </Text>
        )
      ) : (
        <RowsSkeleton />
      )}
    </Section>,
    // Over the whole history every song is by a new artist, nothing to split
    !wholeHistory && (
      <Section
        key="songs"
        title="New songs"
        info={newSongInfo(songTab)}
        tabs={NEW_SONG_TABS}
        tab={songTab}
        onTab={(value) => setSongTab(value as typeof songTab)}
        link={seeAll(newSongs, `/discoveries/new-songs?tab=${songTab}`)}
        right={
          newSongs &&
          newSongs.length > 0 && (
            <AddToPlaylist
              context={{
                type: "specific",
                songIds: newSongs.slice(0, NB_SHOWN).map((t) => t.track.id),
              }}
            />
          )
        }>
        {newSongs ? (
          newSongs.length > 0 ? (
            newSongs.slice(0, NB_SHOWN).map(newTrackRow)
          ) : (
            <Text size="normal" greyed>
              {newSongEmpty(songTab)}
            </Text>
          )
        ) : (
          <RowsSkeleton />
        )}
      </Section>
    ),
    <ReleaseSection
      key="releases"
      title="Released in this period"
      info={RELEASES_INFO}
      releases={releases}
      link={(tab) => `/discoveries/released?tab=${tab}`}
      when="in this period"
    />,
    <Section
      key="old-new"
      title="Old to the world, new to you"
      info={OLD_NEW_INFO}
      link={seeAll(oldNew, "/discoveries/old-new-to-you")}>
      {oldNew ? (
        oldNew.length > 0 ? (
          oldNew.slice(0, NB_SHOWN).map(oldNewRow)
        ) : (
          <Text size="normal" greyed>
            {OLD_NEW_EMPTY}
          </Text>
        )
      ) : (
        <RowsSkeleton />
      )}
    </Section>,
    <Hooked key="hooked" />,
    !wholeHistory && (
      <Section
        key="comebacks"
        title="Back after a break"
        info="Artists you had played at least 10 times, then not for at least 6 months, and played again in this period"
        link={seeAll(overview?.comebacks, "/discoveries/comebacks")}>
        {overview ? (
          overview.comebacks.length > 0 ? (
            overview.comebacks.slice(0, NB_SHOWN).map(comebackRow)
          ) : (
            <Text size="normal" greyed>
              No comebacks in this period.
            </Text>
          )
        ) : (
          <RowsSkeleton />
        )}
      </Section>
    ),
  ].filter(Boolean);

  return (
    <div>
      {hero}
      <StatStrip
        stats={[
          {
            label: "New artists",
            value: overview ? overview.newArtists.toLocaleString() : "—",
            note: "Heard for the first time ever",
          },
          {
            label: "New songs",
            value: overview ? overview.newTracks.toLocaleString() : "—",
            note:
              overview &&
              (wholeHistory
                ? "Every song is new over your whole history"
                : `${overview.newTracksByKnownArtists.toLocaleString()} by artists you knew`),
          },
          {
            label: "Releases heard",
            value: releases ? releases.counts.releases.toLocaleString() : "—",
            note: releases && countsNote(releases.counts),
          },
          // Always 100% over the whole history, plays per song tell instead,
          // like the Habits trait
          wholeHistory
            ? {
                label: "Plays per song",
                value: (overview.plays / overview.newTracks).toLocaleString(
                  undefined,
                  { maximumFractionDigits: 1 },
                ),
                note: "On average over your whole history",
              }
            : {
                label: "Plays of new songs",
                value: overview
                  ? `${percent(overview.newTrackPlays, overview.plays)}%`
                  : "—",
                note: "Of your plays in this period",
              },
        ]}
      />
      <div className={clsx("ruled-columns", s.work)}>{lists}</div>
      <div className={s.sections}>
        <Stick stick={overview?.stick} />
        <ExploringOverTime />
      </div>
    </div>
  );
}
