import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useEdit } from '../../services/editMode';
import { useStill } from '../../hooks/useA11yPrefs';
import { formatsForPhone } from '../../utils/siteFormats';
import { hasOpeningHours, openingStateAt, openingWords, weekRows } from '../../utils/openingState';
import './OpenNowPill.css';

interface Props {
  /**
   * The site: its weekly hours, a date's one-day change and its vacations (the
   * booking calendar's), its zone (LT-318) and its business phone (its clock, LT-702).
   */
  config: {
    workingDays?: (string | null)[] | null;
    dateOverrides?: { date: string; hours: string | null }[] | null;
    vacations?: { startDate?: string | number; endDate?: string | number }[] | null;
    timeZone?: string;
    contact?: { phone?: string | null } | null;
  };
}

/** Kept this far inside the screen's edges when it opens. */
const EDGE = 8;

/**
 * LT-758 (round 6): the "open now" pill beside the business name (Erel's pick,
 * Cult UI's Dynamic Island, MIT, nolly-studio/cult-ui, rebuilt). It says
 * whether the business is open on its own clock and until when, or when it
 * opens next ("פתוח עכשיו · עד 19:00", "סגור · נפתח מחר ב־09:00"), and a tap
 * (Enter, Space) grows it into the week's hours with today marked; a tap
 * again, Escape, a tap outside or a scroll of the page closes it.
 *
 * Free: it moves only when touched. It asks again once, at the minute its
 * words or "today" change (one timer to that minute, set again each time).
 * Held still and in the editor it opens and closes at once.
 */
const OpenNowPill: React.FC<Props> = ({ config }) => {
  const { t, language } = useLanguage();
  const { editing } = useEdit();
  const still = useStill();
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const islandRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const state = openingStateAt(config.workingDays, config.timeZone, now, { dateOverrides: config.dateOverrides, vacations: config.vacations });
  const formats = formatsForPhone(config.contact?.phone, language);
  const words = openingWords(state, t, language, formats);

  // The next minute something changes, and nothing before it.
  const nextChange = state.nextChange;
  useEffect(() => {
    if (nextChange === null) return undefined;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, nextChange - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [nextChange, now]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: PointerEvent) => {
      if (!islandRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      pillRef.current?.focus();
    };
    const scrolled = () => setOpen(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', scrolled);
    };
  }, [open]);

  /**
   * Once, as it opens: the island starts as the pill's own box and stays
   * inside the screen. Written before it opens, so the growth starts there.
   */
  const measure = () => {
    const island = islandRef.current;
    const pill = pillRef.current;
    const panel = panelRef.current;
    if (!island || !pill || !panel) return;
    island.style.setProperty('--lt-island-top', `${pill.offsetHeight}px`);
    island.style.setProperty('--lt-island-shift', '0px');
    const box = panel.getBoundingClientRect();
    const pillBox = pill.getBoundingClientRect();
    const room = document.documentElement.clientWidth || window.innerWidth;
    let shift = 0;
    if (box.right > room - EDGE) shift = room - EDGE - box.right;
    if (box.left + shift < EDGE) shift = EDGE - box.left;
    shift = Math.round(shift);
    island.style.setProperty('--lt-island-shift', `${shift}px`);
    if (box.width > 0 && box.height > 0) {
      const sx = Math.min(1, pillBox.width / box.width);
      const sy = Math.min(1, pillBox.height / box.height);
      // Scaled about this point, the panel's box lands on the pill's.
      const left = pillBox.left - (box.left + shift);
      island.style.setProperty('--lt-island-sx', sx.toFixed(4));
      island.style.setProperty('--lt-island-sy', sy.toFixed(4));
      island.style.setProperty('--lt-island-ox', `${sx < 0.999 ? (left / (1 - sx)).toFixed(1) : 0}px`);
    }
    // Commit the closed size before the open one is set, so it grows from it.
    void getComputedStyle(panel.firstElementChild ?? panel).transform;
  };

  // Only a site with weekly hours has the pill (a lone one-day change does not make one).
  if (!words || !hasOpeningHours(config.workingDays)) return null;
  const toggle = () => {
    if (!open) measure();
    setOpen(!open);
  };
  const rows = weekRows(config.workingDays, state.today, state.todayChange);

  return (
    <div
      ref={islandRef}
      className="lt-island"
      data-state={state.kind === 'closed' ? 'closed' : 'open'}
      data-open={open || undefined}
      data-still={still || editing || undefined}
      data-testid="open-now"
    >
      <button ref={pillRef} type="button" className="lt-island__pill" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        <span className="lt-island__dot" aria-hidden="true" />
        {/* Read as one sentence ("פתוח עכשיו עד 19:00"): the dot between is for the eye. */}
        <span className="lt-island__words">
          {words.state}
          {words.detail && <><span aria-hidden="true"> ·</span>{' '}<span className="lt-island__detail">{words.detail}</span></>}
        </span>
        <ChevronDown className="lt-island__chevron" aria-hidden="true" />
      </button>
      <div ref={panelRef} id={panelId} className="lt-island__panel">
        <span className="lt-island__bg" aria-hidden="true" />
        {/* role="list": Safari drops a list's role once its bullets are gone. */}
        <ul className="lt-island__week" role="list" aria-label={t('about.hours')}>
          {rows.map((row) => (
            <li key={row.weekday} aria-current={row.today ? 'date' : undefined} data-today={row.today || undefined}>
              <span className="lt-island__day">{t(`day.${row.weekday}`)}</span>
              {row.hours ? (
                <span className="lt-island__hours"><span dir="ltr">{formats.hours(row.hours, true)}</span></span>
              ) : (
                <span className="lt-island__hours" data-closed="">{row.changed ? t('openNow.closedToday') : t('time.closed')}</span>
              )}
              {/* Today is not the week: a one-day change, or a vacation. */}
              {row.changed && <span className="lt-island__note">{t('openNow.specialToday')}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default OpenNowPill;
