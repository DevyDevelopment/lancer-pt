import React from 'react';
import { View, Text } from 'react-native';

const MapView = ({ style }) => (
  <View style={[style, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1A1A' }]}>
    <Text style={{ color: '#6B7280' }}>Map shows on iPhone only</Text>
  </View>
);
export const Marker = () => null;
export const Polyline = () => null;
export const PROVIDER_GOOGLE = 'google';
export default MapView;
