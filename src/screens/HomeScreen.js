import React, { useState, useEffect } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { APP_LINKS, COLORS, CUE_STICKS } from '../constants/theme';

export default function HomeScreen({
  profile,
  onStartMatch,
  onBuyOrEquipCue,
  onOpenSettings,
}) {
  const [aiDifficulty, setAiDifficulty] = useState('PRO');
  const [showCuesModal, setShowCuesModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);

  // Hide top status bar immediately on HomeScreen mount
  useEffect(() => {
    RNStatusBar.setHidden(true, 'fade');
  }, []);

  const level = Math.floor(profile.xp / 250) + 1;
  const currentLevelXp = profile.xp % 250;
  const xpNeeded = 250;
  const progressPercent = (currentLevelXp / xpNeeded) * 100;

  const equippedCue =
    CUE_STICKS.find((c) => c.id === profile.equippedCue) || CUE_STICKS[0];

  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.wins / profile.gamesPlayed) * 100)
      : 0;

  const handleShareApp = async () => {
    try {
      await Share.share({
        message: `Challenge your aim with Pool Master 2027! Play 8-Ball vs AI or Pass & Play offline:\n${APP_LINKS.PLAY_STORE_URL}`,
      });
    } catch {
      // Cancelled
    }
  };

  const handleRateApp = async () => {
    try {
      const canOpen = await Linking.canOpenURL(APP_LINKS.MARKET_URL);
      await Linking.openURL(canOpen ? APP_LINKS.MARKET_URL : APP_LINKS.PLAY_STORE_URL);
    } catch {
      Alert.alert('Rate Pool Master', 'Thank you for supporting Anotech Digital Solutions!');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      {/* Hide status bar immediately */}
      <StatusBar hidden />

      {/* Top Header Row (Title, Share, Rate, Settings) */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleLine}>
            <Text style={styles.appTitle}>Pool Master </Text>
            <Text style={styles.appYear}>2027</Text>
          </View>
          <Text style={styles.subtitle}>
            Lvl {level} • {currentLevelXp}/{xpNeeded} XP • 🪙 {profile.coins.toLocaleString()}
          </Text>
        </View>

        <View style={styles.iconActions}>
          <Pressable onPress={handleShareApp} style={styles.iconBox}>
            <Ionicons name="share-social-outline" size={19} color="#38BDF8" />
          </Pressable>
          <Pressable onPress={handleRateApp} style={styles.iconBox}>
            <Ionicons name="star" size={19} color="#FACC15" />
          </Pressable>
          <Pressable onPress={onOpenSettings} style={styles.iconBox}>
            <Ionicons name="settings-outline" size={19} color="#00E676" />
          </Pressable>
        </View>
      </View>

      {/* XP Progress Strip + Stats Button */}
      <View style={styles.progressRow}>
        <View style={styles.xpTrack}>
          <View style={[styles.xpFill, { width: `${progressPercent}%` }]} />
        </View>
        <Pressable onPress={() => setShowStatsModal(true)} style={styles.statsChip}>
          <Ionicons name="stats-chart" size={13} color="#D4AF37" />
          <Text style={styles.statsChipText}>STATS & HISTORY</Text>
        </Pressable>
      </View>

      {/* Cue Armory Banner Card */}
      <View style={styles.armoryCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.armoryLabel}>EQUIPPED CUE STICK</Text>
          <Text style={styles.armoryTitle}>{equippedCue.name}</Text>
          <Text style={styles.armoryDesc}>
            Aim Line: {equippedCue.aimLength}px • Power: {Math.round(equippedCue.powerBonus * 100)}%
          </Text>
        </View>
        <Pressable onPress={() => setShowCuesModal(true)} style={styles.goldBtn}>
          <Text style={styles.goldBtnText}>CUE SHOP</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionHeader}>GAME MODES</Text>

      {/* Mode 1: Solo vs AI */}
      <View style={styles.modeCard}>
        <View style={styles.modeHeader}>
          <Text style={styles.modeTitle}>VS AI OPPONENT</Text>
          <Text style={styles.rewardBadge}>+50 🪙 / +100 XP</Text>
        </View>
        <Text style={styles.modeDesc}>
          Challenge the AI bot in standard 8-Ball rules.
        </Text>

        <View style={styles.diffRow}>
          {['ROOKIE', 'PRO', 'MASTER'].map((diff) => {
            const active = aiDifficulty === diff;
            return (
              <TouchableOpacity
                key={diff}
                style={[styles.diffBtn, active && styles.diffBtnActive]}
                onPress={() => setAiDifficulty(diff)}
              >
                <Text style={[styles.diffText, active && styles.diffTextActive]}>
                  {diff}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => onStartMatch({ mode: 'AI', difficulty: aiDifficulty })}
        >
          <Text style={styles.primaryBtnText}>PLAY VS AI ({aiDifficulty})</Text>
        </TouchableOpacity>
      </View>

      {/* Mode 2: Pass & Play 2P */}
      <Pressable
        style={[styles.listModeCard, { borderLeftWidth: 3, borderLeftColor: '#38BDF8' }]}
        onPress={() => onStartMatch({ mode: 'PVP' })}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.modeTitle}>PASS & PLAY (2P)</Text>
          <Text style={styles.modeMeta}>Two players take turns on the same device</Text>
        </View>
        <View style={styles.playPill}>
          <Text style={[styles.playPillText, { color: '#38BDF8' }]}>PLAY</Text>
        </View>
      </Pressable>

      {/* Mode 3: Free Practice */}
      <Pressable
        style={[styles.listModeCard, { borderLeftWidth: 3, borderLeftColor: '#00E676' }]}
        onPress={() => onStartMatch({ mode: 'PRACTICE' })}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.modeTitle}>FREE PRACTICE</Text>
          <Text style={styles.modeMeta}>Solo table clear • +15 🪙 / +35 XP</Text>
        </View>
        <View style={styles.playPill}>
          <Text style={[styles.playPillText, { color: '#00E676' }]}>PLAY</Text>
        </View>
      </Pressable>

      {/* Cue Armory Modal */}
      <Modal visible={showCuesModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>CUE ARMORY</Text>
            <Text style={styles.modalSub}>Available Coins: {profile.coins.toLocaleString()}</Text>

            {CUE_STICKS.map((cue) => {
              const unlocked = profile.unlockedCues.includes(cue.id);
              const equipped = profile.equippedCue === cue.id;
              return (
                <View key={cue.id} style={styles.cueItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cueName}>{cue.name}</Text>
                    <Text style={styles.cueSpec}>
                      Aim Guide: {cue.aimLength}px • Power: {Math.round(cue.powerBonus * 100)}%
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.cueActionBtn, equipped && styles.cueEquippedBtn]}
                    onPress={() => onBuyOrEquipCue(cue)}
                  >
                    <Text
                      style={[styles.cueActionText, equipped && styles.cueEquippedText]}
                    >
                      {equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `${cue.price} COINS`}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setShowCuesModal(false)}
            >
              <Text style={styles.closeModalText}>CLOSE</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Career Stats Modal */}
      <Modal visible={showStatsModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>CAREER STATISTICS</Text>

            <View style={styles.statGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{profile.gamesPlayed}</Text>
                <Text style={styles.statLbl}>MATCHES</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{profile.wins}</Text>
                <Text style={styles.statLbl}>WINS</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{winRate}%</Text>
                <Text style={styles.statLbl}>WIN RATE</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{profile.ballsPocketed}</Text>
                <Text style={styles.statLbl}>BALLS POTTED</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setShowStatsModal(false)}
            >
              <Text style={styles.closeModalText}>CLOSE</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 36,
    backgroundColor: '#0B0F17',
    flexGrow: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  appTitle: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '900',
  },
  appYear: {
    color: '#00E676',
    fontSize: 22,
    fontWeight: '900',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#131A29',
    borderWidth: 1,
    borderColor: '#263042',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  xpTrack: {
    flex: 1,
    height: 7,
    backgroundColor: '#1E293B',
    borderRadius: 4,
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    backgroundColor: '#00E676',
    borderRadius: 4,
  },
  statsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#161F30',
    borderWidth: 1,
    borderColor: '#D4AF37',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statsChipText: {
    color: '#D4AF37',
    fontSize: 10,
    fontWeight: '800',
  },
  armoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161F30',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D4AF37',
    marginBottom: 18,
    gap: 12,
  },
  armoryLabel: {
    color: '#D4AF37',
    fontSize: 10,
    fontWeight: '800',
  },
  armoryTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  armoryDesc: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  goldBtn: {
    backgroundColor: '#D4AF37',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 10,
  },
  goldBtnText: {
    color: '#0B0F17',
    fontWeight: '900',
    fontSize: 12,
  },
  sectionHeader: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  modeCard: {
    backgroundColor: '#131A29',
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 12,
  },
  modeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modeTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
  },
  rewardBadge: {
    color: COLORS.goldLight,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#1E293B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  modeDesc: {
    color: '#94A3B8',
    fontSize: 12,
    marginBottom: 12,
  },
  diffRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  diffBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#0B0F17',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  diffBtnActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#161F30',
  },
  diffText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
  },
  diffTextActive: {
    color: '#D4AF37',
  },
  primaryBtn: {
    backgroundColor: '#00E676',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#0B0F17',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  listModeCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#131A29',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  modeMeta: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 4,
  },
  playPill: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  playPillText: {
    fontWeight: '900',
    fontSize: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#131A29',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#D4AF37',
  },
  modalTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 4,
  },
  modalSub: {
    color: '#D4AF37',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 14,
  },
  cueItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B0F17',
    padding: 12,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  cueName: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
  },
  cueSpec: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  cueActionBtn: {
    backgroundColor: '#D4AF37',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  cueEquippedBtn: {
    backgroundColor: '#161F30',
    borderWidth: 1,
    borderColor: '#00E676',
  },
  cueActionText: {
    color: '#0B0F17',
    fontSize: 11,
    fontWeight: '900',
  },
  cueEquippedText: {
    color: '#00E676',
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginVertical: 14,
  },
  statBox: {
    width: '48%',
    backgroundColor: '#0B0F17',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  statVal: {
    color: '#D4AF37',
    fontSize: 22,
    fontWeight: '900',
  },
  statLbl: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  closeModalBtn: {
    marginTop: 8,
    backgroundColor: '#1E293B',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  closeModalText: {
    color: '#F8FAFC',
    fontWeight: '800',
    fontSize: 13,
  },
});