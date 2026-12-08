import { Platform } from 'react-native';

import layout from './layout.json';

export const mobileLayout = layout;

export const tabHeaderTopSpacing = Platform.OS === 'ios'
  ? layout.tabHeaderTopSpacing.ios
  : layout.tabHeaderTopSpacing.android;

export const floatingTabBarContentPadding =
  layout.tabBarHeight + layout.tabBarLift + layout.floatingGap + layout.cardPadding;
