import React, { useRef, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useAwake } from '../Layout/heroes/common';

/**
 * The button's fill, as it always was. Its middle colours (accent-violet,
 * accent-cyan) are not colours of the site's theme (tailwind.config.js), so
 * Tailwind draws it as the site's colour into the site's colour: one colour.
 */
const FILL = 'bg-gradient-to-r from-primary via-accent-violet to-primary dark:from-primary-dark dark:via-accent-cyan dark:to-primary-dark';

interface GradientButtonProps {
  href: string;
  label: string;
  /** The button's icon (the calendar, the form, the bag). */
  icon?: ReactNode;
  /** The site's corner and the width, from the hero (rounded-full, w-full...). */
  className?: string;
  /** The editor's handle on the words (data-lt-edit), when the owner can change them. */
  labelAttrs?: Record<string, unknown>;
  /** Less motion asked for, or "stop animations": no light. */
  still?: boolean;
}

/**
 * The hero's main button in its default look (`design.buttonStyle` 'gradient',
 * and every site that stores none): the site's colour, and a light that sweeps
 * over it every few seconds.
 *
 * LT-759: the light is a CSS animation of a transform (index.css,
 * `lt-cta-sheen`), drawn by the compositor, and it waits off screen and in a
 * hidden tab (useAwake). framer-motion moved it from script on every frame for
 * good, and the fill's background position too: the page never stopped asking
 * for frames while it stood still. The fill is one colour (see FILL), so its
 * drift never showed: it stands still, the same picture. A mouse or a finger
 * still grows and presses the button.
 */
const GradientButton: React.FC<GradientButtonProps> = ({ href, label, icon, className = '', labelAttrs, still = false }) => {
  const ref = useRef<HTMLAnchorElement>(null);
  useAwake(ref, !still);
  return (
    <motion.a
      ref={ref}
      href={href}
      className={`group relative inline-flex items-center justify-center px-8 py-4 bg-primary dark:bg-primary-dark text-on-primary dark:text-on-primary-dark ${className} shadow-lg hover:shadow-xl overflow-hidden`}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      aria-label={label}
      data-testid="gradient-button"
    >
      <div className={`absolute inset-0 ${FILL}`} aria-hidden="true" />
      {!still && <div className="lt-cta-sheen absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent" aria-hidden="true" />}
      <span className="relative text-center flex items-center justify-center gap-2">
        <span {...labelAttrs} className="text-center">{label}</span>
        {icon}
      </span>
    </motion.a>
  );
};

export default GradientButton;
