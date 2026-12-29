import type { ReactNode } from 'react';

/** Made new for each page, so each one settles into place. */
export default function PageEnter({ children }: { children: ReactNode }) { return <div className="page-enter">{children}</div>; }
