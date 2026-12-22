import React from 'react';
import { View, Text, TouchableOpacity, Share, StyleSheet, Linking } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, TYPE } from '../../constants/theme';
import { Screen, Button, Banner } from '../../components/ui';

// Install page: web version + PC sideload guide for the iPhone app (free Apple IDs can't share installs).
export const INSTALL_GUIDE_URL = process.env.EXPO_PUBLIC_INSTALL_GUIDE_URL || '';

export default function ShareAppScreen({ navigation }) {
  return (
    <Screen title="Share Lancer PT" onBack={() => navigation.goBack()}>
      <Text style={[TYPE.body, { textAlign: 'center', marginBottom: SPACING.lg }]}>
        Have a cadet scan this with their iPhone camera. It opens the install guide.
      </Text>
      <View style={styles.qrWrap} accessible accessibilityLabel={`QR code for ${INSTALL_GUIDE_URL}`}>
        <QRCode value={INSTALL_GUIDE_URL} size={232} backgroundColor="#FFFFFF" color="#000000" />
      </View>
      <TouchableOpacity onPress={() => Linking.openURL(INSTALL_GUIDE_URL)} accessibilityRole="link">
        <Text style={styles.link}>{INSTALL_GUIDE_URL}</Text>
      </TouchableOpacity>
      <Button
        title="Send link"
        icon="share-outline"
        onPress={() => Share.share({ message: `Get Lancer PT: ${INSTALL_GUIDE_URL}` })}
        style={{ marginTop: SPACING.lg }}
      />
      <View style={{ marginTop: SPACING.lg }}>
        <Banner
          icon="information-circle-outline"
          text="The page puts the web version on their home screen. They need an access key to join."
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  qrWrap: { alignSelf: 'center', backgroundColor: '#FFFFFF', padding: SPACING.base, borderRadius: RADIUS.xl },
  link: { ...TYPE.caption, color: COLORS.primary, textAlign: 'center', marginTop: SPACING.md, textDecorationLine: 'underline' },
});
