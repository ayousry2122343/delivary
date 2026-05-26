class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    required this.wsBaseUrl,
    required this.tenantSlug,
    required this.paymobIframeId,
    required this.googleMapsApiKey,
  });

  final String apiBaseUrl;
  final String wsBaseUrl;
  final String tenantSlug;
  final String paymobIframeId;
  final String googleMapsApiKey;

  factory AppConfig.development() => const AppConfig(
        apiBaseUrl: 'http://10.0.2.2:3000',
        wsBaseUrl: 'ws://10.0.2.2:3000',
        tenantSlug: 'demo',
        paymobIframeId: '',
        googleMapsApiKey: '',
      );

  factory AppConfig.production({
    required String apiBaseUrl,
    required String tenantSlug,
    required String paymobIframeId,
    required String googleMapsApiKey,
  }) =>
      AppConfig(
        apiBaseUrl: apiBaseUrl,
        wsBaseUrl: apiBaseUrl.replaceFirst('http', 'ws'),
        tenantSlug: tenantSlug,
        paymobIframeId: paymobIframeId,
        googleMapsApiKey: googleMapsApiKey,
      );
}
