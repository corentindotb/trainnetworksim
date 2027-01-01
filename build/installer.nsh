; Mise à jour par l'installateur : quand une version est déjà en place, il la remplace au même
; endroit sans rien redemander. Les parties sont dans AppData et ne sont jamais touchées.
; La langue est celle de Windows, l'anglais si le jeu ne la parle pas : NSIS la choisit seul.
; Textes propres au jeu, et ceux qui manquent en italien dans electron-builder. Insérés après les langues, avant tout le reste.
!macro customHeader
  !pragma warning disable 6030 ; ces textes italiens remplacent des textes anglais
  LangString chooseInstallationOptions 1040 "Scegli le opzioni di installazione"
  LangString chooseUninstallationOptions 1040 "Scegli le opzioni di disinstallazione"
  LangString whichInstallationShouldBeRemoved 1040 "Quale installazione vuoi rimuovere?"
  LangString whoShouldThisApplicationBeInstalledFor 1040 "Per chi vuoi installare il gioco?"
  LangString selectUserMode 1040 "Scegli se il gioco deve essere disponibile per tutti gli utenti o solo per te"
  LangString whichInstallationRemove 1040 "Il gioco è installato sia per tutti gli utenti sia solo per te.$\r$\nQuale installazione vuoi rimuovere?"
  LangString freshInstallForAll 1040 "Nuova installazione per tutti gli utenti (servono i diritti di amministratore)."
  LangString freshInstallForCurrent 1040 "Nuova installazione solo per l’utente attuale."
  LangString onlyForMe 1040 "Solo per &me"
  LangString forAll 1040 "Per &tutti gli utenti di questo computer"
  LangString loginWithAdminAccount 1040 "Per continuare devi accedere con un account amministratore..."
  LangString perUserInstallExists 1040 "Esiste già un’installazione per l’utente."
  LangString perUserInstall 1040 "Esiste un’installazione per l’utente."
  LangString perMachineInstallExists 1040 "Esiste già un’installazione per tutti gli utenti."
  LangString perMachineInstall 1040 "Esiste un’installazione per tutti gli utenti."
  LangString reinstallUpgrade 1040 "Sarà reinstallata o aggiornata."
  LangString uninstall 1040 "Sarà disinstallata."
  !ifndef BUILD_UNINSTALLER
    LangString majInstaller 1036 "Installer ${PRODUCT_NAME}"
    LangString majNouveau 1036 "Version ${VERSION}.$\r$\n$\r$\nClique sur Suivant pour choisir où installer le jeu."
    LangString majMettre 1036 "Mettre à jour ${PRODUCT_NAME}"
    LangString majReparer 1036 "Réparer ${PRODUCT_NAME}"
    LangString majRemplace 1036 "La version $majAvant est déjà installée dans :$\r$\n$majDossier$\r$\n$\r$\nElle sera remplacée par la version ${VERSION} au même endroit. Tes parties et tes réglages sont conservés.$\r$\n$\r$\nClique sur Suivant pour lancer la mise à jour."
    LangString majOuvert 1036 "${PRODUCT_NAME} est ouvert. Enregistre ta partie, ferme le jeu, puis réessaie."
    LangString majInstaller 1033 "Install ${PRODUCT_NAME}"
    LangString majNouveau 1033 "Version ${VERSION}.$\r$\n$\r$\nClick Next to choose where to install the game."
    LangString majMettre 1033 "Update ${PRODUCT_NAME}"
    LangString majReparer 1033 "Repair ${PRODUCT_NAME}"
    LangString majRemplace 1033 "Version $majAvant is already installed in:$\r$\n$majDossier$\r$\n$\r$\nIt will be replaced by version ${VERSION} in the same place. Your games and settings are kept.$\r$\n$\r$\nClick Next to start the update."
    LangString majOuvert 1033 "${PRODUCT_NAME} is running. Save your game, close it, then try again."
    LangString majInstaller 1031 "${PRODUCT_NAME} installieren"
    LangString majNouveau 1031 "Version ${VERSION}.$\r$\n$\r$\nKlick auf Weiter, um den Ordner für das Spiel zu wählen."
    LangString majMettre 1031 "${PRODUCT_NAME} aktualisieren"
    LangString majReparer 1031 "${PRODUCT_NAME} reparieren"
    LangString majRemplace 1031 "Version $majAvant ist bereits installiert in:$\r$\n$majDossier$\r$\n$\r$\nSie wird am selben Ort durch Version ${VERSION} ersetzt. Deine Spiele und Einstellungen bleiben erhalten.$\r$\n$\r$\nKlick auf Weiter, um die Aktualisierung zu starten."
    LangString majOuvert 1031 "${PRODUCT_NAME} ist geöffnet. Speichere dein Spiel, schließ es und versuch es dann noch einmal."
    LangString majInstaller 3082 "Instalar ${PRODUCT_NAME}"
    LangString majNouveau 3082 "Versión ${VERSION}.$\r$\n$\r$\nHaz clic en Siguiente para elegir dónde instalar el juego."
    LangString majMettre 3082 "Actualizar ${PRODUCT_NAME}"
    LangString majReparer 3082 "Reparar ${PRODUCT_NAME}"
    LangString majRemplace 3082 "La versión $majAvant ya está instalada en:$\r$\n$majDossier$\r$\n$\r$\nSe sustituirá por la versión ${VERSION} en el mismo lugar. Tus partidas y ajustes se conservan.$\r$\n$\r$\nHaz clic en Siguiente para empezar la actualización."
    LangString majOuvert 3082 "${PRODUCT_NAME} está abierto. Guarda tu partida, cierra el juego e inténtalo de nuevo."
    LangString majInstaller 1040 "Installa ${PRODUCT_NAME}"
    LangString majNouveau 1040 "Versione ${VERSION}.$\r$\n$\r$\nClicca su Avanti per scegliere dove installare il gioco."
    LangString majMettre 1040 "Aggiorna ${PRODUCT_NAME}"
    LangString majReparer 1040 "Ripara ${PRODUCT_NAME}"
    LangString majRemplace 1040 "La versione $majAvant è già installata in:$\r$\n$majDossier$\r$\n$\r$\nSarà sostituita dalla versione ${VERSION} nello stesso posto. Le tue partite e le tue impostazioni restano.$\r$\n$\r$\nClicca su Avanti per avviare l’aggiornamento."
    LangString majOuvert 1040 "${PRODUCT_NAME} è aperto. Salva la partita, chiudi il gioco, poi riprova."
    LangString majInstaller 1046 "Instalar ${PRODUCT_NAME}"
    LangString majNouveau 1046 "Versão ${VERSION}.$\r$\n$\r$\nClique em Próximo para escolher onde instalar o jogo."
    LangString majMettre 1046 "Atualizar ${PRODUCT_NAME}"
    LangString majReparer 1046 "Reparar ${PRODUCT_NAME}"
    LangString majRemplace 1046 "A versão $majAvant já está instalada em:$\r$\n$majDossier$\r$\n$\r$\nEla será substituída pela versão ${VERSION} no mesmo lugar. Seus jogos e suas configurações são mantidos.$\r$\n$\r$\nClique em Próximo para iniciar a atualização."
    LangString majOuvert 1046 "${PRODUCT_NAME} está aberto. Salve seu jogo, feche-o e tente de novo."
  !endif
!macroend
!ifndef BUILD_UNINSTALLER
  Var majTrouvee   ; « 1 » si une version est déjà installée, ou si le jeu a lancé la mise à jour
  Var majDemandee  ; « 1 » si le jeu lui-même a lancé l'installateur
  Var majAvant
  Var majDossier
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
    StrCpy $majTitre "$(majInstaller)"
    StrCpy $majTexte "$(majNouveau)"
    ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      StrCpy $majTrouvee "1"
      ReadRegStr $majAvant SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
      StrCpy $majTitre "$(majMettre)"
      ${if} $majAvant == "${VERSION}"
        StrCpy $majTitre "$(majReparer)"
      ${endIf}
      ; chemin abrégé au milieu, pour tenir sur une ligne
      System::Call 'shlwapi::PathCompactPathEx(t .R9, t "$INSTDIR", i 50, i 0)'
      StrCpy $majDossier $R9
      StrCpy $majTexte "$(majRemplace)"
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
        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(majOuvert)" /SD IDCANCEL IDRETRY +2
        Quit
      ${loop}
    ${endIf}
    !insertmacro _CHECK_APP_RUNNING
  !macroend
!endif
