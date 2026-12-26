import { validateNewYearNotice } from '../../scripts/holidays/new-year';
import type { Decision } from '../../scripts/holidays/update';

const url = 'https://www.gov.cn/notice.htm';
const decision = (rest: string[], work: string[] = []): Decision => ({
  id: 'ny',
  rest,
  work,
  inLieu: [],
  basis: 'Offline notice completeness fixture',
  evidence: [],
});
const validate = (year: number, text: string, dates: Decision) =>
  validateNewYearNotice(year, [{ url, text }], dates);
const rest2019 = ['2018-12-30', '2018-12-31', '2019-01-01'];
const notice2019 =
  '国务院办公厅关于2019年部分节假日安排的通知。2018年12月6日公布。现将元旦、春节等安排通知如下。一、元旦：2018年12月30日至2019年1月1日放假调休，共3天。2018年12月29日（星期六）上班。二、春节：2月4日至10日放假调休。';

describe('cross-year New Year notice completeness', () => {
  it('reads the complete 2019 section independently of evidence quotes', () => {
    expect(() =>
      validate(2019, notice2019, decision(rest2019, ['2018-12-29']))
    ).not.toThrow();
  });
  it.each([
    decision(['2019-01-01'], ['2018-12-29']),
    decision(rest2019),
    decision(rest2019, ['2018-12-28']),
    decision([...rest2019, '2018-12-28'], ['2018-12-29']),
  ])(
    'rejects omitted or invented dates even with a plausible excerpt',
    dates => {
      dates.evidence = [{ url, quote: '元旦放假调休，共3天。' }];
      expect(() => validate(2019, notice2019, dates)).toThrow('Cross-year');
    }
  );
  it('resolves omitted years, omitted end months and weekday parentheses', () => {
    expect(() =>
      validate(
        2027,
        '一、元旦：12月31日（周四）至1月3日（周日）放假调休，共4天，12月26日（星期六）上班。二、春节：2月5日至13日放假。',
        decision(
          ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'],
          ['2026-12-26']
        )
      )
    ).not.toThrow();
    expect(() =>
      validate(
        2012,
        '元旦：1月1日至3日放假调休，共3天。2011年12月31日（星期六）上班。',
        decision(['2012-01-01', '2012-01-02', '2012-01-03'], ['2011-12-31'])
      )
    ).not.toThrow();
  });
  it.each(['元旦 ', '元旦放假安排：', '元旦放假安排如下：', '元旦放假安排。'])(
    'recognizes %s without relying on a colon',
    heading => {
      const notice = `${heading}2018 年 12 月 30 日至 2019 年 1 月 1 日放假调休，共 3 天。2018 年 12 月 29 日上班。`;
      expect(() =>
        validate(2019, notice, decision(rest2019, ['2018-12-29']))
      ).not.toThrow();
      expect(() => validate(2019, notice, decision(['2019-01-01']))).toThrow(
        'Cross-year'
      );
    }
  );
  it('checks a work date list with both explicit years', () => {
    expect(() =>
      validate(
        2019,
        '元旦：2018年12月30日至2019年1月1日放假，共3天。2018年12月29日、2019年1月5日上班。',
        decision(rest2019, ['2018-12-29', '2019-01-05'])
      )
    ).not.toThrow();
  });
  it.each([
    '元旦：放假日期为2018年12月30日至2019年1月1日，共3天；上班日期为2018年12月29日。',
    '元旦放假时间：12月30日至1月1日，共3天。12月29日上班。',
  ])('checks dates following the action in %s', text => {
    expect(() =>
      validate(2019, text, decision(rest2019, ['2018-12-29']))
    ).not.toThrow();
    expect(() => validate(2019, text, decision(['2019-01-01']))).toThrow(
      'Cross-year'
    );
  });
  it('retains both dates of a comma-separated makeup list and rejects unclassified December dates', () => {
    const rest = ['2026-01-01', '2026-01-02', '2026-01-03'];
    const text =
      '元旦：2026年1月1日至3日放假调休，共3天。2025年12月27日，2026年1月4日上班。';
    expect(() =>
      validate(2026, text, decision(rest, ['2025-12-27', '2026-01-04']))
    ).not.toThrow();
    expect(() => validate(2026, text, decision(rest, ['2026-01-04']))).toThrow(
      'work dates'
    );
    expect(() =>
      validate(
        2026,
        '元旦：1月1日至3日放假。12月27日安排另见附件。',
        decision(rest)
      )
    ).toThrow('Cannot verify');
  });
  it('checks a previous-year work date when all rest dates are in January', () => {
    expect(() =>
      validate(
        2012,
        '元旦：1月1日至3日放假调休，共3天。2011年12月31日（星期六）上班。',
        decision(['2012-01-01', '2012-01-02', '2012-01-03'])
      )
    ).toThrow('work dates');
  });
  it('accepts the 2023 break with previous-year rest and no makeup work', () => {
    expect(() =>
      validate(
        2023,
        '一、元旦：2022年12月31日至2023年1月2日放假调休，共3天。二、春节：1月21日至27日放假调休。',
        decision(['2022-12-31', '2023-01-01', '2023-01-02'])
      )
    ).not.toThrow();
  });
  it('rejects dates unsupported by any named New Year section', () => {
    expect(() =>
      validate(2019, '2018年12月30日公布节假日公告。', decision(rest2019))
    ).toThrow('lack notice evidence');
    expect(() =>
      validate(2019, '元旦：1月1日放假。', decision(rest2019))
    ).toThrow('lack notice evidence');
  });
  it('rejects a day-count mismatch and impossible or reversed notice dates', () => {
    expect(() =>
      validate(2019, notice2019.replace('共3天', '共4天'), decision(rest2019))
    ).toThrow('day count');
    expect(() =>
      validate(2019, '元旦：12月32日至1月1日放假。', decision(rest2019))
    ).toThrow('Invalid notice date');
    expect(() =>
      validate(
        2019,
        '元旦：2019年1月1日至2018年12月31日放假。',
        decision(rest2019)
      )
    ).toThrow('Invalid New Year notice range');
  });
  it('accepts identical sources and rejects conflicting cross-year amendments', () => {
    expect(() =>
      validateNewYearNotice(
        2019,
        [
          { url, text: notice2019 },
          { url: `${url}?copy`, text: notice2019 },
        ],
        decision(rest2019, ['2018-12-29'])
      )
    ).not.toThrow();
    expect(() =>
      validateNewYearNotice(
        2019,
        [
          { url, text: notice2019 },
          {
            url: `${url}?amended`,
            text: notice2019.replace('12月29日', '12月28日'),
          },
        ],
        decision(rest2019, ['2018-12-29'])
      )
    ).toThrow('work dates');
    expect(() =>
      validateNewYearNotice(
        2019,
        [
          { url, text: notice2019 },
          { url: `${url}?amended`, text: '元旦：2019年1月1日放假，共1天。' },
        ],
        decision(rest2019, ['2018-12-29'])
      )
    ).toThrow('rest dates');
  });
  it('leaves ordinary single-year fixtures compatible', () => {
    expect(() =>
      validate(2026, '离线测试公告。', decision(['2026-01-01']))
    ).not.toThrow();
    expect(() =>
      validate(2026, '元旦：1月1日至3日放假。', decision(['2026-01-01']))
    ).not.toThrow();
    expect(() =>
      validate(
        2026,
        '元旦：1月1日至3日放假。国务院办公厅。2025年12月1日。',
        decision(['2026-01-01'])
      )
    ).not.toThrow();
  });
});
