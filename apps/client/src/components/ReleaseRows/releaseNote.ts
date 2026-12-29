import { DateFormatter } from "../../services/date";

// The subtitles of release rows: when it came out and how soon it was first
// played. Release dates are "YYYY", "YYYY-MM" or "YYYY-MM-DD".

// services/tools' plural, which can't load outside a browser
const plural = (n: number, word: string) =>
  `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

// A release day as a local date, so no time zone moves it to the day before
const localDate = (date: string) => {
  const [year, month = 1, day = 1] = date.split("-").map(Number) as number[];
  return new Date(year!, month - 1, day);
};

// "Mar 14" in thisYear, "Mar 14, 2024" otherwise or when thisYear is left
// out, "May 2026" or "2026" for the dates Spotify only has to the month or year
function releaseDateText(date: string, thisYear?: number) {
  if (date.length === 4) {
    return date;
  }
  const local = localDate(date);
  if (date.length === 7) {
    return DateFormatter.toShortMonthYear(local);
  }
  return local.getFullYear() === thisYear
    ? DateFormatter.toDayMonth(local)
    : DateFormatter.toDayMonthYear(local);
}

function delayText(days: number) {
  if (days === 0) {
    return "day one";
  }
  if (days < 7) {
    return `${plural(days, "day")} later`;
  }
  // Up to 8 weeks: "1 month" after "7 weeks" would read as going back
  if (days < 60) {
    return `${plural(Math.floor(days / 7), "week")} later`;
  }
  if (days < 730) {
    return `${plural(Math.floor(days / 30), "month")} later`;
  }
  return `${plural(Math.floor(days / 365), "year")} later`;
}

// Lists can span years: only this year's dates go without their year
export function releaseNote(
  row: { releaseDate: string; days: number | null; firstPlay: string },
  thisYear = new Date().getFullYear(),
) {
  const out = `Out ${releaseDateText(row.releaseDate, thisYear)}`;
  if (row.days !== null) {
    return `${out} · ${delayText(row.days)}`;
  }
  const firstPlay = new Date(row.firstPlay);
  return `${out} · first played ${
    firstPlay.getFullYear() === thisYear
      ? DateFormatter.toDayMonth(firstPlay)
      : DateFormatter.toDayMonthYear(firstPlay)
  }`;
}

export const countsNote = (counts: { dayOne: number; firstWeek: number }) =>
  `${counts.dayOne.toLocaleString()} on day one · ${counts.firstWeek.toLocaleString()} in the first week`;

export const oldNewNote = (row: { releaseDate: string; years: number }) =>
  `Out ${row.releaseDate.slice(0, 4)} · first heard ${plural(row.years, "year")} later`;

// An album's or song's page: "Released Jan 23, 2026 · first played 5 days
// later"
export function releasedText(
  release: { date: string; days: number | null },
  label = "Released",
) {
  const text = `${label} ${releaseDateText(release.date)}`;
  if (release.days === null) {
    return text;
  }
  return release.days === 0
    ? `${text} · played on day one`
    : `${text} · first played ${delayText(release.days)}`;
}
