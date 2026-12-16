import { useEffect, useState } from 'react';
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, EASY_GROUP, achievement } from '../game/achievements';
import { NATIONS } from '../game/nations';
import { earnedCount, type EarnedMark } from '../game/profile';
import type { Difficulty, NationId } from '../game/types';
import { Bar, Card, Sheet } from './common';
import { clearBanners, dismissBanner, useBanners, useProfile } from './profileStore';

/** How long a banner stays up before the next one. */
const BANNER_MS = 5000;

function where(m: EarnedMark): string {
  const nation = NATIONS[m.nation as NationId]?.name;
  return `${m.club}${nation ? `, ${nation}` : ''} · ${m.season}/${String(m.season + 1).slice(2)}`;
}

/** Every achievement by group, with the ones this chairman has earned. */
export function AchievementsPanel({ difficulty }: { difficulty?: Difficulty }) {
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
        <p className="fineprint ach-note">
          Earned once, in any career, and kept on this device. {difficulty === 'Easy' ? 'This career is on Easy, so it' : 'A career on Easy'} can only earn the{' '}
          {EASY_GROUP} group.
        </p>
      </Card>
      {ACHIEVEMENT_GROUPS.map((group) => {
        const list = ACHIEVEMENTS.filter((a) => a.group === group);
        const done = list.filter((a) => profile.achievements[a.id]).length;
        return (
          <Card
            key={group}
            title={
              <span className="ach-group">
                {group}
                <span className="muted">
                  {done}/{list.length}
                </span>
              </span>
            }
          >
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

export function AchievementsSheet({ onClose, difficulty }: { onClose: () => void; difficulty?: Difficulty }) {
  return (
    <Sheet title="Achievements" onClose={onClose}>
      <AchievementsPanel difficulty={difficulty} />
    </Sheet>
  );
}

/** A button that shows the count and opens the list. */
export function AchievementsButton({ difficulty, className = 'btn ghost' }: { difficulty?: Difficulty; className?: string }) {
  const profile = useProfile();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>
        ★ Achievements · {earnedCount(profile)} of {ACHIEVEMENTS.length}
      </button>
      {open && <AchievementsSheet onClose={() => setOpen(false)} difficulty={difficulty} />}
    </>
  );
}

/**
 * The banner for an achievement just earned. It sits above everything, quick
 * sim included, and goes away by itself: it never stops play.
 */
export function AchievementBanner({ difficulty }: { difficulty?: Difficulty }) {
  const banners = useBanners();
  const [open, setOpen] = useState(false);
  const id = banners[0];
  const a = id ? achievement(id) : undefined;

  useEffect(() => {
    if (!id) return;
    const t = setTimeout(() => dismissBanner(id), BANNER_MS);
    return () => clearTimeout(t);
  }, [id]);
  // Banners belong to the career on screen.
  useEffect(() => clearBanners, []);

  return (
    <>
      {a && (
        <button
          className="ach-banner"
          role="status"
          onClick={() => {
            clearBanners();
            setOpen(true);
          }}
        >
          <span className="ach-banner-star" aria-hidden="true">
            ★
          </span>
          <span className="ach-banner-text">
            <span className="ach-banner-top">Achievement earned{banners.length > 1 ? ` · ${banners.length - 1} more` : ''}</span>
            <strong>{a.name}</strong>
            <span className="ach-banner-how">{a.how}</span>
          </span>
        </button>
      )}
      {open && <AchievementsSheet onClose={() => setOpen(false)} difficulty={difficulty} />}
    </>
  );
}
