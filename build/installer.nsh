!define MUI_BGCOLOR "080E18"
!define MUI_TEXTCOLOR "E5EDF8"

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Selamat datang di 3Zane Asset Downloader"
  !define MUI_WELCOMEPAGE_TEXT "Wizard ini akan memasang 3Zane Asset Downloader di komputer Anda.$\r$\n$\r$\nPilih Berikutnya untuk meninjau persetujuan instalasi."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Hapus 3Zane Asset Downloader"
  !define MUI_WELCOMEPAGE_TEXT "Wizard ini akan menghapus 3Zane Asset Downloader dari komputer Anda."
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

!macro customUninstallPage
  !define MUI_UNFINISHPAGE_TITLE "3Zane Asset Downloader telah dihapus"
  !define MUI_UNFINISHPAGE_TEXT "3Zane Asset Downloader berhasil dihapus dari komputer Anda."
!macroend
