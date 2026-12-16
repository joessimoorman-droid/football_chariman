import { useEffect } from 'react';
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, type Achievement } from '../game/achievements';
import { NATION_IDS, NATIONS } from '../game/nations';
import { earnedCount, type ChairmanProfile, type EarnedMark } from '../game/profile';
import type { NationId } from '../game/types';
import { Bar, Card } from './common';
import { Flag } from './Flag';
import { clearBanners, dismissBanner, useBanners, useProfile } from './profileStore';

/** How long a banner stays up before the next one. */
const BANNER_MS = 5000;

function where(m: EarnedMark): string {
  const nation = NATIONS[m.nation as NationId]?.name;
  return `${m.club}${nation ? `, ${nation}` : ''} · ${m.season}/${String(m.season + 1).slice(2)}`;
}

function GroupTitle({ group, list, profile }: { group: string; list: Achievement[]; profile: ChairmanProfile }) {
  return (
    <span className="ach-group">
      {group}
      <span className="muted">
        {list.filter((a) => profile.achievements[a.id]).length}/{list.length}
      </span>
    </span>
  );
}

/** The two title achievements of every nation, one row per nation. */
function NationTitles({ list, profile }: { list: Achievement[]; profile: ChairmanProfile }) {
  return (
    <Card title={<GroupTitle group="Nation titles" list={list} profile={profile} />}>
      <p className="ach-how ach-titles-how">Win a nation's top-tier title on any difficulty for the first star, and on Normal or Hard for the second.</p>
      <table className="ach-titles">
        <thead>
          <tr>
            <th scope="col">Nation</th>
            <th scope="col">Any</th>
            <th scope="col">Normal</th>
          </tr>
        </thead>
        <tbody>
          {NATION_IDS.map((n) => {
            const pair = list.filter((a) => a.nation === n);
            return (
              <tr key={n}>
                <th scope="row">
                  <Flag nation={n} width={24} />
                  <span>
                    {NATIONS[n].name}
                    <small>{NATIONS[n].tiers[0].name}</small>
                  </span>
                </th>
                {(['Easy', 'Normal'] as const).map((level) => {
                  const a = pair.find((x) => x.level === level);
                  const got = !!a && !!profile.achievements[a.id];
                  return (
                    <td key={level} className={got ? 'earned' : ''}>
                      <span aria-hidden="true">{got ? '★' : '☆'}</span>
                      <span className="sr-only">{got ? 'Earned' : 'Not earned yet'}</span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

/** Every achievement by group, with the ones this chairman has earned. */
export function AchievementsPanel() {
  const profile = useProfile();
  const got = earnedCount(profile);
  return (
    <div className="stack">
      <Card>
        <div className="ach-total">
          <strong>
            {got} of {ACHIEVEMENTS.length}
          </strong>
          <span className="muted">achievements earned</span>
        </div>
        <Bar value={got} max={ACHIEVEMENTS.length} color="var(--good)" />
        <p className="fineprint ach-note">Earned once, in any career and on any difficulty, and kept on this device.</p>
      </Card>
      {ACHIEVEMENT_GROUPS.map((group) => {
        const list = ACHIEVEMENTS.filter((a) => a.group === group);
        if (group === 'Nation titles') return <NationTitles key={group} list={list} profile={profile} />;
        return (
          <Card key={group} title={<GroupTitle group={group} list={list} profile={profile} />}>
            <ul className="ach-list">
              {list.map((a) => {
                const mark = profile.achievements[a.id];
                return (
                  <li key={a.id} className={mark ? 'earned' : ''}>
                    <span className="ach-mark" aria-hidden="true">
                      {mark ? '★' : '☆'}
                    </span>
                    <div>
                      <div className="ach-name">
                        {a.name}
                        <span className="sr-only">{mark ? ' (earned)' : ' (not earned yet)'}</span>
                      </div>
                      <div className="ach-how">{a.how}</div>
                      {mark && <div className="ach-where">{where(mark)}</div>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * The banner for an achievement or unlock just earned. It sits above
 * everything, quick sim included, and goes away by itself: it never stops play.
 */
export function ProfileBanner({ onOpen }: { onOpen: () => void }) {
  const banners = useBanners();
  const b = banners[0];
  const key = b?.key;

  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => dismissBanner(key), BANNER_MS);
    return () => clearTimeout(t);
  }, [key]);
  // Banners belong to the career on screen.
  useEffect(() => clearBanners, []);

  if (!b) return null;
  return (
    <button
      className="ach-banner"
      role="status"
      onClick={() => {
        clearBanners();
        onOpen();
      }}
    >
      <span className="ach-banner-star" aria-hidden="true">
        ★
      </span>
      <span className="ach-banner-text">
        <span className="ach-banner-top">
          {b.top}
          {banners.length > 1 ? ` · ${banners.length - 1} more` : ''}
        </span>
        <strong>{b.name}</strong>
        <span className="ach-banner-how">{b.how}</span>
      </span>
    </button>
  );
}
