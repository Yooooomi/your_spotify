import mongoose from "mongoose";

import {
  addTrackIdsToUser,
  storeInUser,
  storeFirstListenedAtIfLess,
} from "../database";
import { TrackModel, AlbumModel, ArtistModel } from "../database/Models";
import { Album, SpotifyAlbum } from "../database/schemas/album";
import { Artist } from "../database/schemas/artist";
import { Infos } from "../database/schemas/info";
import { SpotifyTrack, Track } from "../database/schemas/track";
import { SpotifyAPI } from "../tools/apis/spotifyApi";
import { longWriteDbLock } from "../tools/lock";
import { logger } from "../tools/logger";
import { Metrics } from "../tools/metrics";
import { minOfArray, uniqBy } from "../tools/misc";
import { compact } from "../tools/utils";

const toTracks = (userId: string, spotifyTracks: SpotifyTrack[]) => {
  const tracks = spotifyTracks.map<Track>((track) => {
    logger.info(
      `Storing non existing track ${track.name} by ${track.artists[0]?.name}`,
    );
    return {
      ...track,
      album: track.album.id,
      artists: track.artists.map((e) => e.id),
    };
  });
  Metrics.ingestedTracksTotal.inc({ user: userId }, tracks.length);

  return tracks;
};

const toAlbums = (userId: string, spotifyAlbums: SpotifyAlbum[]) => {
  const albums: Album[] = spotifyAlbums.map((alb) => {
    logger.info(
      `Storing non existing album ${alb.name} by ${alb.artists[0]?.name}`,
    );

    return { ...alb, artists: alb.artists.map((art) => art.id) };
  });
  Metrics.ingestedAlbumsTotal.inc({ user: userId }, albums.length);

  return albums;
};

export const getTracks = async (userId: string, ids: string[]) => {
  const client = new SpotifyAPI(userId);
  return toTracks(userId, compact(await client.getTracks(ids)));
};

export const getAlbums = async (userId: string, ids: string[]) => {
  const client = new SpotifyAPI(userId);
  return toAlbums(userId, compact(await client.getAlbums(ids)));
};

export const getArtists = async (userId: string, ids: string[]) => {
  const client = new SpotifyAPI(userId);
  const spotifyArtists = compact(await client.getArtists(ids));

  for (const spotifyArtist of spotifyArtists) {
    logger.info(`Storing non existing artist ${spotifyArtist.name}`);
  }

  Metrics.ingestedArtistsTotal.inc({ user: userId }, spotifyArtists.length);

  return spotifyArtists;
};

// Search and recently played already return full tracks with their album,
// no need to ask Spotify for them again
export const getTracksAlbumsArtists = async (
  userId: string,
  spotifyTracks: SpotifyTrack[],
) => {
  const ids = spotifyTracks.map((track) => track.id);
  const storedTracks: Track[] = await TrackModel.find({ id: { $in: ids } });
  const missingTracks = uniqBy(
    spotifyTracks.filter(
      (track) =>
        !storedTracks.find(
          (stored) => stored.id.toString() === track.id.toString(),
        ),
    ),
    (track) => track.id,
  );

  if (missingTracks.length === 0) {
    logger.info("No missing tracks, passing...");
    return { tracks: [], albums: [], artists: [] };
  }

  const tracks = toTracks(userId, missingTracks);
  const relatedArtists = [...new Set(tracks.flatMap((e) => e.artists))];
  const relatedAlbums = uniqBy(
    missingTracks.map((track) => track.album),
    (album) => album.id,
  );

  const storedAlbums: Album[] = await AlbumModel.find({
    id: { $in: relatedAlbums.map((alb) => alb.id) },
  });
  const missingAlbums = relatedAlbums.filter(
    (alb) =>
      !storedAlbums.find((salb) => salb.id.toString() === alb.id.toString()),
  );

  const storedArtists: Artist[] = await ArtistModel.find({
    id: { $in: relatedArtists },
  });
  const missingArtistIds = relatedArtists.filter(
    (alb) =>
      !storedArtists.find((salb) => salb.id.toString() === alb.toString()),
  );

  const albums = toAlbums(userId, missingAlbums);
  const artists =
    missingArtistIds.length > 0
      ? await getArtists(userId, missingArtistIds)
      : [];

  return { tracks, albums, artists };
};

export async function storeTrackAlbumArtist({
  tracks,
  albums,
  artists,
}: {
  tracks?: Track[];
  albums?: Album[];
  artists?: Artist[];
}) {
  if (tracks) {
    await TrackModel.create(uniqBy(tracks, (item) => item.id));
  }
  if (albums) {
    await AlbumModel.create(uniqBy(albums, (item) => item.id));
  }
  if (artists) {
    await ArtistModel.create(uniqBy(artists, (item) => item.id));
  }
}

export async function storeIterationOfLoop(
  userId: string,
  iterationTimestamp: number,
  tracks: Track[],
  albums: Album[],
  artists: Artist[],
  infos: Omit<Infos, "owner">[],
) {
  await longWriteDbLock.lock();

  await storeTrackAlbumArtist({ tracks, albums, artists });

  await addTrackIdsToUser(userId, infos);

  await storeInUser("_id", new mongoose.Types.ObjectId(userId), {
    lastTimestamp: iterationTimestamp,
  });

  const min = minOfArray(infos, (item) => item.played_at.getTime());

  if (min) {
    const minInfo = infos[min.minIndex]?.played_at;
    if (minInfo) {
      await storeFirstListenedAtIfLess(userId, minInfo);
    }
  }

  longWriteDbLock.unlock();
}
