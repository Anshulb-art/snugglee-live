import { createContext } from 'react';

/** A decorative frame owns its portrait opening, including previews and small seats. */
export const AvatarDecorationContext = createContext<number | null>(null);
