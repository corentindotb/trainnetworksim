; Mise à jour par l'installateur : quand une version est déjà en place, il la remplace au même
; endroit sans rien redemander. Les parties sont dans AppData et ne sont jamais touchées.
!ifndef BUILD_UNINSTALLER
  Var majTrouvee   ; « 1 » si une version est déjà installée, ou si le jeu a lancé la mise à jour
  Var majDemandee  ; « 1 » si le jeu lui-même a lancé l'installateur
  Var majAvant
  Var majTitre
  Var majTexte

  ; electron-builder ne les fournit plus dès qu'on remplace sa vérification « jeu ouvert »
  !include "getProcessInfo.nsh"
  Var pid

  !macro customInit
    StrCpy $majTrouvee "0"
    StrCpy $majDemandee "0"
    ${StdUtils.TestParameter} $R8 "updated"
    ${if} $R8 == "true"
      StrCpy $majTrouvee "1"
      StrCpy $majDemandee "1"
    ${endIf}
    StrCpy $majTitre "Installer ${PRODUCT_NAME}"
    StrCpy $majTexte "Version ${VERSION}.$\r$\n$\r$\nClique sur Suivant pour choisir où installer le jeu."
    ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      StrCpy $majTrouvee "1"
      ReadRegStr $majAvant SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
      StrCpy $majTitre "Mettre à jour ${PRODUCT_NAME}"
      ${if} $majAvant == "${VERSION}"
        StrCpy $majTitre "Réparer ${PRODUCT_NAME}"
      ${endIf}
      ; chemin abrégé au milieu, pour tenir sur une ligne
      System::Call 'shlwapi::PathCompactPathEx(t .R9, t "$INSTDIR", i 50, i 0)'
      StrCpy $majTexte "La version $majAvant est déjà installée dans :$\r$\n$R9$\r$\n$\r$\nElle sera remplacée par la version ${VERSION} au même endroit. Tes parties et tes réglages sont conservés.$\r$\n$\r$\nClique sur Suivant pour lancer la mise à jour."
    ${endIf}
  !macroend

  ; Insérée avant toutes les pages : à partir d'ici, « déjà installé » vaut « mise à jour »,
  ; ce qui saute le choix du dossier et garde les raccourcis.
  !macro customWelcomePage
    !undef isUpdated
    !define isUpdated `"$majTrouvee" == "1"`
    Function accueilAvant
      ${if} ${UAC_IsInnerInstance}
        Abort
      ${endIf}
    FunctionEnd
    !define MUI_PAGE_CUSTOMFUNCTION_PRE accueilAvant
    !define MUI_WELCOMEPAGE_TITLE "$majTitre"
    !define MUI_WELCOMEPAGE_TEXT "$majTexte"
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  ; Pas de question « pour moi ou pour tous » : on garde le choix de la première installation.
  !macro customInstallMode
    ${if} "$majTrouvee" == "1"
      ${if} $hasPerMachineInstallation == "1"
      ${andIf} $hasPerUserInstallation == "0"
        StrCpy $isForceMachineInstall "1"
      ${else}
        StrCpy $isForceCurrentInstall "1"
      ${endIf}
    ${endIf}
  !macroend

  ; Jeu encore ouvert : on laisse enregistrer avant de fermer, sauf si le jeu a tout préparé lui-même.
  !macro customCheckAppRunning
    !insertmacro IS_POWERSHELL_AVAILABLE
    ${if} "$majDemandee" == "0"
      ${do}
        !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
        ${if} $R0 != 0
          ${exitDo}
        ${endIf}
        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${PRODUCT_NAME} est ouvert. Enregistre ta partie, ferme le jeu, puis clique sur Recommencer." /SD IDCANCEL IDRETRY +2
        Quit
      ${loop}
    ${endIf}
    !insertmacro _CHECK_APP_RUNNING
  !macroend
!endif
