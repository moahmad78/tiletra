import React, { useState, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
} from "react-native";
import { Globe, Check, X, Search } from "lucide-react-native";
import { useTranslation, SupportedLanguage } from "../store/i18nStore";

interface LanguageModalProps {
  visible: boolean;
  onClose: () => void;
  isFirstLaunch?: boolean;
}

export default function LanguageModal({
  visible,
  onClose,
  isFirstLaunch = false,
}: LanguageModalProps) {
  const { language, setLanguage, languages, t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");

  const filteredLanguages = useMemo(() => {
    if (!searchQuery.trim()) return languages;
    const q = searchQuery.toLowerCase().trim();
    return languages.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q)
    );
  }, [languages, searchQuery]);

  const handleSelect = (code: SupportedLanguage) => {
    setLanguage(code);
    if (!isFirstLaunch) {
      onClose();
    }
  };

  const handleConfirmAndClose = () => {
    // Ensure the selected or default language is persisted to AsyncStorage & marked selected
    setLanguage(language);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleConfirmAndClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={isFirstLaunch ? undefined : onClose}
      >
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Globe size={20} color="#08264f" />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.title}>
                {isFirstLaunch
                  ? "Choose Language / भाषा चुनें"
                  : t("common.selectLanguage")}
              </Text>
              <Text style={styles.subtitle}>
                {t("common.selectLanguagePrompt")} • अपनी भाषा चुनें
              </Text>
            </View>
            {!isFirstLaunch && (
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <X size={18} color="#5b6b82" />
              </TouchableOpacity>
            )}
          </View>

          {/* Search Bar for Quick Filtering */}
          <View style={styles.searchContainer}>
            <Search size={16} color="#74829a" />
            <TextInput
              style={styles.searchInput}
              placeholder={(() => {
                const v = t("common.searchLanguage");
                return v && v !== "common.searchLanguage" ? v : "Search language / भाषा खोजें...";
              })()}
              placeholderTextColor="#74829a"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery("")}>
                <X size={15} color="#74829a" />
              </TouchableOpacity>
            )}
          </View>

          {/* Scrollable Language Options List */}
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.optionsList}
            showsVerticalScrollIndicator={true}
            keyboardShouldPersistTaps="handled"
          >
            {filteredLanguages.map((l) => {
              const isSelected = language === l.code;
              return (
                <TouchableOpacity
                  key={l.code}
                  style={[
                    styles.langOption,
                    isSelected && styles.langOptionSelected,
                  ]}
                  onPress={() => handleSelect(l.code)}
                  activeOpacity={0.7}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.nativeName,
                        isSelected && styles.nativeNameSelected,
                      ]}
                    >
                      {l.nativeName}
                    </Text>
                    <Text style={styles.langName}>{l.name}</Text>
                  </View>
                  {isSelected && (
                    <View style={styles.checkCircle}>
                      <Check size={14} color="#FFF" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
            {filteredLanguages.length === 0 && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>
                  No languages found matching "{searchQuery}"
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Bottom Confirmation Button */}
          {isFirstLaunch && (
            <TouchableOpacity
              style={styles.continueBtn}
              onPress={handleConfirmAndClose}
              activeOpacity={0.85}
            >
              <Text style={styles.continueBtnText}>
                {t("common.continue")} / Continue
              </Text>
            </TouchableOpacity>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    width: "100%",
    maxWidth: 420,
    maxHeight: "82%",
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#f3f7fc",
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    color: "#08264f",
  },
  subtitle: {
    fontSize: 12,
    color: "#5b6b82",
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: "#eef3f9",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f3f7fc",
    borderWidth: 1,
    borderColor: "#e3e9f2",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    color: "#0b2447",
  },
  scrollArea: {
    maxHeight: 320,
  },
  optionsList: {
    paddingVertical: 2,
    gap: 8,
  },
  langOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#f3f7fc",
    borderWidth: 1.5,
    borderColor: "#eef3f9",
  },
  langOptionSelected: {
    backgroundColor: "#eef3f9",
    borderColor: "#08264f",
  },
  nativeName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0b2447",
  },
  nativeNameSelected: {
    color: "#08264f",
    fontWeight: "600",
  },
  langName: {
    fontSize: 12,
    color: "#5b6b82",
    marginTop: 2,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#08264f",
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: {
    paddingVertical: 24,
    alignItems: "center",
  },
  emptyStateText: {
    fontSize: 13,
    color: "#74829a",
  },
  continueBtn: {
    backgroundColor: "#08264f",
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 14,
  },
  continueBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
});
