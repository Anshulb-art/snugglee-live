import React from 'react';
import { Text } from 'react-native';

/** Guard dynamic ReactNode values at native container boundaries. */
export function safeRNChild(node: React.ReactNode): React.ReactNode {
  if (typeof node === 'string' || typeof node === 'number') return <Text>{String(node)}</Text>;
  if (Array.isArray(node)) return node.map((child, index) => <React.Fragment key={`safe-${index}`}>{safeRNChild(child)}</React.Fragment>);
  if (React.isValidElement(node) && node.type === React.Fragment) {
    const fragment = node as React.ReactElement<{ children?: React.ReactNode }>;
    return React.cloneElement(fragment, undefined, safeRNChild(fragment.props.children));
  }
  return node;
}
