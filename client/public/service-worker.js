async function enableSidePanelOnActionClick() {
  try {
    if (!chrome?.sidePanel?.setPanelBehavior) {
      console.warn('Daily Cricket: chrome.sidePanel.setPanelBehavior is unavailable.');
      return;
    }

    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (error) {
    console.error('Daily Cricket: failed to configure side panel behavior:', error);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void enableSidePanelOnActionClick();
});

if (chrome?.runtime?.onStartup) {
  chrome.runtime.onStartup.addListener(() => {
    void enableSidePanelOnActionClick();
  });
}

void enableSidePanelOnActionClick();
