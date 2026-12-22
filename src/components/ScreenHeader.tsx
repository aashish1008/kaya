import type { ReactNode } from 'react';
import './ScreenHeader.css';

type Props = {
  title: string;
  /** Small muted line above the title (date, week, etc.). */
  eyebrow?: string | undefined;
  /** Right-hand action (button or chip). */
  action?: ReactNode;
};

export function ScreenHeader({ title, eyebrow, action }: Props) {
  return (
    <header className="screen-header">
      <div>
        {eyebrow ? <p className="screen-header__eyebrow">{eyebrow}</p> : null}
        <h1 className="screen-header__title">{title}</h1>
      </div>
      {action}
    </header>
  );
}
