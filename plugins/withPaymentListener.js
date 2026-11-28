const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
  createRunOncePlugin,
  AndroidConfig,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KOTLIN_PACKAGE_PATH = 'com/vaultpace/app/paymentlistener';

/**
 * Expo Config Plugin to inject native VaultPace Payment Notification Listener
 * into the Android native project during `expo prebuild`.
 */
function withPaymentListener(config) {
  // 1. AndroidManifest.xml: Permissions, Service, and Receiver
  config = withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);

    // Ensure <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    const permissions = manifest['uses-permission'];
    const hasPostNotifications = permissions.some(
      (p) => p.$ && p.$['android:name'] === 'android.permission.POST_NOTIFICATIONS'
    );
    if (!hasPostNotifications) {
      permissions.push({
        $: {
          'android:name': 'android.permission.POST_NOTIFICATIONS',
        },
      });
    }

    // Ensure <service>
    if (!mainApplication.service) {
      mainApplication.service = [];
    }
    const hasService = mainApplication.service.some(
      (s) =>
        s.$ &&
        (s.$['android:name'] === '.paymentlistener.PaymentNotificationListenerService' ||
          s.$['android:name'] === 'com.vaultpace.app.paymentlistener.PaymentNotificationListenerService')
    );
    if (!hasService) {
      mainApplication.service.push({
        $: {
          'android:name': '.paymentlistener.PaymentNotificationListenerService',
          'android:label': 'VaultPace Payment Detector',
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.service.notification.NotificationListenerService',
                },
              },
            ],
          },
        ],
      });
    }

    // Ensure <receiver>
    if (!mainApplication.receiver) {
      mainApplication.receiver = [];
    }
    const hasReceiver = mainApplication.receiver.some(
      (r) =>
        r.$ &&
        (r.$['android:name'] === '.paymentlistener.PaymentActionReceiver' ||
          r.$['android:name'] === 'com.vaultpace.app.paymentlistener.PaymentActionReceiver')
    );
    if (!hasReceiver) {
      mainApplication.receiver.push({
        $: {
          'android:name': '.paymentlistener.PaymentActionReceiver',
          'android:exported': 'false',
        },
      });
    }

    return config;
  });

  // 2. MainApplication.kt: Register PaymentListenerPackage
  config = withMainApplication(config, (config) => {
    let contents = config.modResults.contents;

    // Add import if missing
    if (!contents.includes('com.vaultpace.app.paymentlistener.PaymentListenerPackage')) {
      contents = contents.replace(
        /package\s+[\w.]+/,
        `$&\n\nimport com.vaultpace.app.paymentlistener.PaymentListenerPackage`
      );
    }

    // Register package in getPackages()
    if (!contents.includes('PaymentListenerPackage()')) {
      if (contents.includes('PackageList(this).packages.apply {')) {
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          'PackageList(this).packages.apply {\n              add(PaymentListenerPackage())'
        );
      } else if (contents.includes('PackageList(this).packages')) {
        contents = contents.replace(
          'PackageList(this).packages',
          'PackageList(this).packages.apply { add(PaymentListenerPackage()) }'
        );
      } else if (contents.includes('getPackages(): List<ReactPackage>')) {
        contents = contents.replace(
          /(getPackages\(\)[^{]*\{)/,
          '$1\n            val packages = PackageList(this).packages.toMutableList()\n            packages.add(PaymentListenerPackage())\n            return packages'
        );
      }
    }

    config.modResults.contents = contents;
    return config;
  });

  // 3. DangerousMod: Copy native Kotlin files into android project
  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const platformRoot = config.modRequest.platformProjectRoot;

      const sourceDir = path.join(projectRoot, 'plugins', 'native', 'paymentlistener');
      const targetDir = path.join(
        platformRoot,
        'app',
        'src',
        'main',
        'java',
        ...KOTLIN_PACKAGE_PATH.split('/')
      );

      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      if (fs.existsSync(sourceDir)) {
        const files = fs.readdirSync(sourceDir);
        for (const file of files) {
          if (file.endsWith('.kt')) {
            const srcPath = path.join(sourceDir, file);
            const dstPath = path.join(targetDir, file);
            fs.copyFileSync(srcPath, dstPath);
          }
        }
      }

      return config;
    },
  ]);

  return config;
}

module.exports = createRunOncePlugin(withPaymentListener, 'withPaymentListener', '1.0.0');
