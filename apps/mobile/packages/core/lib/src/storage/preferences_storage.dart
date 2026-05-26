import 'package:shared_preferences/shared_preferences.dart';

class PreferencesStorage {
  PreferencesStorage(this._prefs);
  final SharedPreferences _prefs;

  static const _localeKey = 'locale';
  static const _themeKey = 'theme_mode';

  String get locale => _prefs.getString(_localeKey) ?? 'en';
  set locale(String value) => _prefs.setString(_localeKey, value);

  String get themeMode => _prefs.getString(_themeKey) ?? 'system';
  set themeMode(String value) => _prefs.setString(_themeKey, value);
}
