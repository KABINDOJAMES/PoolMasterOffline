import React from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { APP_LINKS } from '../constants/theme';

const POCKET_OPTIONS = [
  { key: 'SMALL', label: 'Small' },
  { key: 'NORMAL', label: 'Normal' },
  { key: 'LARGE', label: 'Large' },
];

export default function SettingsScreen({
  settings,
  onSettingsUpdated,
  onBack,
}) {
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const updateField = (key, value) => {
    onSettingsUpdated({ ...settings, [key]: value });
  };

  const handleOpenLink = async (url) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Unable to Open Link', `Could not open ${url}`);
      }
    } catch {
      Alert.alert('Connection Error', 'Please check your internet connection and try again.');
    }
  };

  const handleRateUs = async () => {
    try {
      const canOpen = await Linking.canOpenURL(APP_LINKS.MARKET_URL);
      await Linking.openURL(canOpen ? APP_LINKS.MARKET_URL : APP_LINKS.PLAY_STORE_URL);
    } catch {
      Alert.alert('Rate Pool Master', 'Thank you for rating Pool Master 2027!');
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Play Pool Master 2027 offline & challenge your aim!\n${APP_LINKS.PLAY_STORE_URL}`,
      });
    } catch {
      // Cancelled
    }
  };

  return (
    <View style={styles.wrapper}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={18} color="#F8FAFC" />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={{ width: 64 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Gameplay Controls */}
        <Text style={styles.sectionHeader}>GAMEPLAY</Text>
        <View style={styles.card}>
          {/* Aiming Wheel */}
          <View style={styles.row}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>Aiming Wheel</Text>
              <Text style={styles.rowSub}>
                Use the sliding wheel to adjust aim instead of dragging on the table
              </Text>
            </View>
            <Switch
              value={settings.aimingWheel}
              onValueChange={(v) => updateField('aimingWheel', v)}
              trackColor={{ false: '#334155', true: '#00E676' }}
              thumbColor="#F8FAFC"
            />
          </View>

          <View style={styles.divider} />

          {/* Tap to Shoot */}
          <View style={styles.row}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>Tap to Shoot</Text>
              <Text style={styles.rowSub}>
                Tap the table to shoot immediately along your aimed line
              </Text>
            </View>
            <Switch
              value={settings.tapToShoot}
              onValueChange={(v) => updateField('tapToShoot', v)}
              trackColor={{ false: '#334155', true: '#00E676' }}
              thumbColor="#F8FAFC"
            />
          </View>

          <View style={styles.divider} />

          {/* Sounds (default ON) */}
          <View style={styles.row}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>Sounds</Text>
              <Text style={styles.rowSub}>
                Cue strike, ball collisions, rail rebounds, and pocket audio
              </Text>
            </View>
            <Switch
              value={settings.sounds}
              onValueChange={(v) => updateField('sounds', v)}
              trackColor={{ false: '#334155', true: '#00E676' }}
              thumbColor="#F8FAFC"
            />
          </View>

          <View style={styles.divider} />

          {/* Pocket Size (Small, Normal, Large — default Normal) */}
          <View style={styles.row}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.rowTitle}>Pocket Size</Text>
              <Text style={styles.rowSub}>Adjust table pocket opening width</Text>
            </View>
            <View style={styles.segmentGroup}>
              {POCKET_OPTIONS.map((opt) => {
                const active = settings.pocketSize === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => updateField('pocketSize', opt.key)}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Support & Legal Links */}
        <Text style={styles.sectionHeader}>SUPPORT & LEGAL</Text>
        <View style={styles.card}>
          <Pressable onPress={handleRateUs} style={styles.linkRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="star" size={19} color="#FACC15" />
              <Text style={styles.rowTitle}>Rate Us</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable onPress={handleShare} style={styles.linkRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="share-social-outline" size={19} color="#38BDF8" />
              <Text style={styles.rowTitle}>Share App</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            onPress={() => handleOpenLink(APP_LINKS.PRIVACY_POLICY_URL)}
            style={styles.linkRow}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="shield-checkmark-outline" size={19} color="#00E676" />
              <Text style={styles.rowTitle}>Privacy Policy</Text>
            </View>
            <Ionicons name="open-outline" size={17} color="#94A3B8" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            onPress={() => handleOpenLink(APP_LINKS.TERMS_URL)}
            style={styles.linkRow}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="document-text-outline" size={19} color="#CBD5E1" />
              <Text style={styles.rowTitle}>Terms & Services</Text>
            </View>
            <Ionicons name="open-outline" size={17} color="#94A3B8" />
          </Pressable>
        </View>

        {/* About Developer Card */}
        <Text style={styles.sectionHeader}>About Developer - Kabindo4</Text>
        <View style={styles.aboutCard}>
          <Text style={styles.aboutText}>Anotech Digital Solutions</Text>

          <TouchableOpacity onPress={() => handleOpenLink(APP_LINKS.DEVELOPER_URL)}>
            <Text style={[styles.aboutSubText, { textDecorationLine: 'underline' }]}>
              anotechdigital.com
            </Text>
          </TouchableOpacity>

          <View style={styles.versionRow}>
            <Text style={styles.versionText}>Version {appVersion}</Text>
            <Text style={styles.buildText}>Ecosystem Build</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: '#0B0F17',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#131A29',
    borderRadius: 8,
  },
  backText: {
    color: '#F8FAFC',
    fontWeight: '700',
    fontSize: 13,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '900',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionHeader: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 8,
  },
  card: {
    backgroundColor: '#131A29',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  rowTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#1E293B',
  },
  segmentGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  segmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1E293B',
  },
  segmentBtnActive: {
    backgroundColor: '#D4AF37',
  },
  segmentText: {
    color: '#CBD5E1',
    fontWeight: '800',
    fontSize: 12,
  },
  segmentTextActive: {
    color: '#0B0F17',
  },
  aboutCard: {
    backgroundColor: '#131A29',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#D4AF37',
    marginBottom: 20,
  },
  aboutText: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  aboutSubText: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  versionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  versionText: {
    color: '#00E676',
    fontWeight: '800',
    fontSize: 12,
  },
  buildText: {
    color: '#D4AF37',
    fontWeight: '700',
    fontSize: 12,
  },
});