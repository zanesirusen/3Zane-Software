!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Welcome to 3Zane Asset Downloader Setup"
  !define MUI_WELCOMEPAGE_TEXT "This wizard will install 3Zane Asset Downloader on your computer.$\r$\n$\r$\nSelect Next to review the installation agreement."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Uninstall 3Zane Asset Downloader"
  !define MUI_WELCOMEPAGE_TEXT "This wizard will remove 3Zane Asset Downloader from your computer."
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

!macro customUninstallPage
  !define MUI_UNFINISHPAGE_TITLE "3Zane Asset Downloader was uninstalled"
  !define MUI_UNFINISHPAGE_TEXT "3Zane Asset Downloader was successfully uninstalled from your computer."
!macroend
