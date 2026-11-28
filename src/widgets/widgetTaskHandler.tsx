import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { getWidgetSnapshot, saveWidgetSnapshot } from './widgetSync';
import { VaultGaugeWidget } from './VaultGaugeWidget';
import { VaultStatsWidget } from './VaultStatsWidget';
import { VaultActionsWidget } from './VaultActionsWidget';
import { VaultQuickAddWidget } from './VaultQuickAddWidget';
import { VaultOverviewWidget } from './VaultOverviewWidget';

/**
 * Headless Task Handler for VaultPace Android Home Screen Widgets.
 * Runs in background/headless mode when widgets are added, updated, resized, or clicked.
 * Passes live responsive width and height dimensions from widgetInfo to all widgets.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const { widgetInfo, widgetAction, clickAction, renderWidget } = props;

  // If widget was deleted from home screen, exit immediately
  if (widgetAction === 'WIDGET_DELETED') {
    return;
  }

  // Load the lightweight AsyncStorage snapshot without waking SQLite or store
  const snapshot = await getWidgetSnapshot();

  const width = widgetInfo?.width || 160;
  const height = widgetInfo?.height || 160;

  // Handle in-widget interactive clicks (e.g. Privacy Eye toggle)
  if (widgetAction === 'WIDGET_CLICK') {
    if (clickAction === 'TOGGLE_WIDGET_PRIVACY') {
      const nextMasked = !snapshot.isPrivacyMasked;
      const updatedSnapshot = {
        ...snapshot,
        isPrivacyMasked: nextMasked,
        updatedAt: Date.now(),
      };
      await saveWidgetSnapshot(updatedSnapshot);

      switch (widgetInfo.widgetName) {
        case 'VaultGaugeWidget':
          renderWidget(
            <VaultGaugeWidget
              snapshot={updatedSnapshot}
              width={width}
              height={height}
            />
          );
          break;
        case 'VaultStatsWidget':
          renderWidget(
            <VaultStatsWidget
              snapshot={updatedSnapshot}
              width={width}
              height={height}
            />
          );
          break;
        case 'VaultOverview':
          renderWidget(<VaultOverviewWidget snapshot={updatedSnapshot} />);
          break;
        default:
          renderWidget(
            <VaultGaugeWidget
              snapshot={updatedSnapshot}
              width={width}
              height={height}
            />
          );
          break;
      }
      return;
    }
  }

  // Render appropriate widget according to widget name with live width & height
  switch (widgetInfo.widgetName) {
    case 'VaultGaugeWidget':
      renderWidget(
        <VaultGaugeWidget
          snapshot={snapshot}
          width={width}
          height={height}
        />
      );
      break;

    case 'VaultStatsWidget':
      renderWidget(
        <VaultStatsWidget
          snapshot={snapshot}
          width={width}
          height={height}
        />
      );
      break;

    case 'VaultActionsWidget':
      renderWidget(
        <VaultActionsWidget
          snapshot={snapshot}
          width={width}
          height={height}
        />
      );
      break;

    case 'VaultQuickAdd':
      renderWidget(<VaultQuickAddWidget />);
      break;

    case 'VaultOverview':
      renderWidget(<VaultOverviewWidget snapshot={snapshot} />);
      break;

    default:
      break;
  }
}

// Automatically register task handler with AppRegistry upon module load
registerWidgetTaskHandler(widgetTaskHandler);
