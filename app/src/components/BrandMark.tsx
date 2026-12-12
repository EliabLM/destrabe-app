import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { cssInterop } from 'nativewind';

cssInterop(Svg, {
  className: { target: 'style', nativeStyleToProp: { color: 'color' } },
});

export function BrandMark({ size }: { size: number }) {
  return (
    <Svg
      testID="marca-destrabe"
      width={size}
      height={size}
      viewBox="18.5 16.5 67 67"
      className="text-primary-foreground"
    >
      <Path
        fill="currentColor"
        d="M22.5 16.5H48a33.5 33.5 0 0 1 0 67H40A17.5 17.5 0 0 1 22.5 66V44L37.5 53V66A2.5 2.5 0 0 0 40 68.5H48a18.5 18.5 0 0 0 0-37H22.5Z"
      />
    </Svg>
  );
}
