// Buttons (design.md §5, §7). Primary = solid ink; secondary = ink outline; quiet = underlined
// text; danger = wrong-colour fill (only for "Replace progress"). Min height 56 (48 for quiet);
// text wraps instead of truncating, so long Vietnamese labels never get cut off.

import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cx } from '../lib/cx';
import { Icon, type IconName } from './Icon';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

interface CommonProps {
  variant?: ButtonVariant;
  /** Full width (primary actions on phones). */
  block?: boolean;
  /** `sm` = 14 px label with tighter padding (writing tools); height stays ≥ 56 px. */
  size?: 'md' | 'sm';
  /** Leading icon. */
  icon?: IconName;
  /** Keyboard hint shown only on devices with a fine pointer, e.g. t('ui.keys.enter'). */
  keyHint?: string;
  children?: ReactNode;
}

function classes({ variant = 'secondary', block, size = 'md' }: CommonProps, extra?: string) {
  return cx(styles.btn, styles[variant], block && styles.block, size === 'sm' && styles.sm, extra);
}

function Content({ icon, keyHint, children, size }: CommonProps) {
  return (
    <>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} />}
      {children != null && <span className={styles.label}>{children}</span>}
      {keyHint && (
        <span className={styles.keyHint} aria-hidden="true">
          {keyHint}
        </span>
      )}
    </>
  );
}

export interface ButtonProps extends CommonProps, Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Toggle state for tool buttons (Write while active): renders aria-pressed. */
  pressed?: boolean;
  ref?: Ref<HTMLButtonElement>;
  'data-testid'?: string;
}

export function Button({ variant, block, size, icon, keyHint, children, pressed, className, type = 'button', ref, ...rest }: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={classes({ variant, block, size }, className)}
      aria-pressed={pressed}
      {...rest}
    >
      <Content icon={icon} keyHint={keyHint} size={size}>
        {children}
      </Content>
    </button>
  );
}

export interface ButtonLinkProps extends CommonProps, Omit<LinkProps, 'children' | 'className'> {
  className?: string;
  'data-testid'?: string;
}

/** A router link that looks like a button (e.g. "Start review" on Today). */
export function ButtonLink({ variant, block, size, icon, keyHint, children, className, ...rest }: ButtonLinkProps) {
  return (
    <Link className={classes({ variant, block, size }, className)} {...rest}>
      <Content icon={icon} keyHint={keyHint} size={size}>
        {children}
      </Content>
    </Link>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  icon: IconName;
  /** Accessible name (required: the button has no visible text). */
  label: string;
  ref?: Ref<HTMLButtonElement>;
  'data-testid'?: string;
}

/** 48 × 48 round icon-only button (flow exit ×, back ‹, clear search). */
export function IconButton({ icon, label, className, type = 'button', ref, ...rest }: IconButtonProps) {
  return (
    <button ref={ref} type={type} className={cx(styles.iconBtn, className)} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}
