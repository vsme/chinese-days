import type { Decision, Source } from './update';

function requireFact(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`ny: ${message}`);
}

// Read the named section, excluding the introductory list of holiday names and
// the publication date. This check is independent of the model's evidence quote.
function sections(text: string): string[] {
  const compact = text.normalize('NFKC').replace(/\s+/g, '');
  const headings = [
    ...compact.matchAll(
      /(元旦|春节|清明|劳动|端午|国庆|中秋)节?(?:假期|放假(?:调休)?安排)?(?:如下)?(?::|。?(?=(?:\d{4}年)?\d{1,2}月\d{1,2}日|放假(?:时间|日期)))/g
    ),
  ];
  return headings.flatMap((heading, index) => {
    if (heading[1] !== '元旦') return [];
    const start = (heading.index ?? 0) + heading[0].length;
    const body = compact.slice(start, headings[index + 1]?.index);
    return [body.split('国务院办公厅', 1)[0]];
  });
}

function dateFacts(text: string, year: number): string[] {
  const tokens = text.matchAll(/(?:(\d{4})年)?(?:(\d{1,2})月)?(\d{1,2})日/g);
  const days: string[] = [];
  let previous:
    | { year: number; month: number; day: string; end: number }
    | undefined;
  for (const token of tokens) {
    const month = token[2] ? Number(token[2]) : previous?.month;
    requireFact(month !== undefined, 'Cannot determine the notice date month');
    const calendarYear = token[1]
      ? Number(token[1])
      : token[2]
        ? month === 12
          ? year - 1
          : year
        : (previous?.year ?? year);
    const day = `${calendarYear}-${String(month).padStart(2, '0')}-${token[3].padStart(2, '0')}`;
    const parsed = new Date(`${day}T00:00:00Z`);
    requireFact(
      Number.isFinite(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === day,
      `Invalid notice date ${day}`
    );
    if (
      previous &&
      /至|到|[-—~～]/.test(text.slice(previous.end, token.index))
    ) {
      const length = (Date.parse(day) - Date.parse(previous.day)) / 86400000;
      requireFact(length >= 0 && length <= 31, 'Invalid New Year notice range');
      for (let offset = 1; offset <= length; offset++)
        days.push(
          new Date(Date.parse(previous.day) + offset * 86400000)
            .toISOString()
            .slice(0, 10)
        );
    } else days.push(day);
    previous = {
      year: calendarYear,
      month,
      day,
      end: (token.index ?? 0) + token[0].length,
    };
  }
  return days;
}

export function validateNewYearNotice(
  year: number,
  sources: Source[],
  holiday: Decision
): void {
  const noticeSections = sources.flatMap(source => sections(source.text));
  // Detect December independently of word order and punctuation. A truncated
  // extraction must not pass merely because we failed to parse a date clause.
  const december = /12月\d{1,2}日/;
  if (!noticeSections.some(section => december.test(section))) {
    requireFact(
      ![...holiday.rest, ...holiday.work].some(day =>
        day.startsWith(`${year - 1}-`)
      ),
      'Previous-year dates lack notice evidence'
    );
    return;
  }
  for (const section of noticeSections) {
    const facts = { rest: new Set<string>(), work: new Set<string>() };
    // A comma between dates can be a list separator, as in "12月27日，1月4日上班".
    const text = section.replace(
      /(日(?:\([^)]*\))?),(?=(?:\d{4}年)?(?:\d{1,2}月)?\d{1,2}日)/g,
      '$1、'
    );
    for (const clause of text.split(/[。;,]/)) {
      const work = /上班|补班/.test(clause);
      const rest = /放假|补休/.test(clause);
      if (!work && !rest) continue;
      requireFact(!(work && rest), 'Ambiguous New Year schedule');
      const dates = work ? facts.work : facts.rest;
      for (const day of dateFacts(clause, year)) dates.add(day);
    }
    requireFact(facts.rest.size > 0, 'Cannot verify the cross-year rest dates');
    // Reject unfamiliar wording rather than silently dropping a December date.
    for (const match of section.matchAll(/12月(\d{1,2})日/g)) {
      const day = `${year - 1}-12-${match[1].padStart(2, '0')}`;
      requireFact(
        facts.rest.has(day) || facts.work.has(day),
        `Cannot verify ${day} in New Year notice`
      );
    }
    const total = /共(\d+)天/.exec(section);
    if (total)
      requireFact(
        facts.rest.size === Number(total[1]),
        'New Year notice range and day count disagree'
      );
    for (const field of ['rest', 'work'] as const)
      requireFact(
        facts[field].size === holiday[field].length &&
          holiday[field].every(day => facts[field].has(day)),
        `Cross-year ${field} dates do not match the complete New Year notice`
      );
  }
}
