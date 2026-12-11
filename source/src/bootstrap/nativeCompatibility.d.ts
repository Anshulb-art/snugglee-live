import type { ComponentType } from 'react';
export type BootstrapResult = { status: 'ready'; App: ComponentType } | { status: 'rebuild'; missing: string[] } | { status: 'error'; detail: string };
export function loadNativeApplication(options: { platform: string; getExpoModule: (name: string) => any; getNativeModule: (name: string) => any; loadApp: () => ComponentType }): BootstrapResult;
export const expoModules: string[];
export const androidModules: string[];
