# Installe une ancienne version, y dépose une partie, puis la met à jour de deux façons :
# à la main avec l'installateur, puis comme le fait le jeu lui-même.
param([Parameter(Mandatory)][string]$Ancien, [Parameter(Mandatory)][string]$Nouveau, [Parameter(Mandatory)][string]$Version, [string]$Depart = '1.0.0')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$Ancien = (Resolve-Path $Ancien).Path; $Nouveau = (Resolve-Path $Nouveau).Path

function Fiches { @(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Grand R*seau*' }) }
function Dossier { $f = Fiches; if ($f.Count -ne 1) { throw "$($f.Count) installations au lieu d'une" }; Split-Path (($f[0].UninstallString -split '"')[1]) }
function Installee($v) { $f = Fiches; if ($f.Count -ne 1 -or $f[0].DisplayVersion -ne $v) { throw "version $($f.DisplayVersion) au lieu de $v" }; "version $v dans $(Dossier)" }
function Jeu { Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith($script:dir) } }
function Photo($nom) { $r = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = [System.Drawing.Bitmap]::new($r.Width, $r.Height); $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($r.Location, [System.Drawing.Point]::Empty, $r.Size); $b.Save("$PWD\$nom") }
function Fenetre { [System.Windows.Automation.AutomationElement]::RootElement.FindAll('Children', [System.Windows.Automation.Condition]::TrueCondition) | Where-Object { $_.Current.ClassName -eq '#32770' -and $_.Current.Name -like '*Grand R*seau*' } | Select-Object -First 1 }
function Textes($f) { ($f.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name }) -join ' | ' }
function Appuyer($f, $motif) { $b = $f.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition) | Where-Object { $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' -and $_.Current.IsEnabled -and $_.Current.Name -match $motif } | Select-Object -First 1; if (-not $b) { return $false }; $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); $true }
# L'installateur parle la langue de Windows, l'anglais s'il ne la connaît pas.
$mots = @{ en = 'Update Grand', 'Next >', 'Finish'; fr = 'Mettre à jour Grand', 'Suivant >', 'Fermer'; de = 'Grand Réseau aktualisieren', 'Weiter >', 'Fertigstellen'; es = 'Actualizar Grand', 'Siguiente >', 'Terminar'; it = 'Aggiorna Grand', 'Avanti >', 'Chiudi'; pt = 'Atualizar Grand', 'Próximo >', 'Concluir' }
$lg = (Get-UICulture).TwoLetterISOLanguageName; if (-not $mots[$lg]) { $lg = 'en' }; $titre, $suite, $bout = $mots[$lg]; "Windows en $((Get-UICulture).Name), installateur attendu en « $lg »"
function Attendre($quoi, $s, [scriptblock]$test) { $fin = (Get-Date).AddSeconds($s); while ((Get-Date) -lt $fin) { $v = & $test; if ($v) { return $v }; Start-Sleep -Milliseconds 400 }; Photo 'essai-echec.png'; throw "attente dépassée : $quoi" }

# ancienne version et une partie faite avec elle
Start-Process $Ancien '/S' -Wait; $dir = Dossier; "Départ : $(Installee $Depart)"
$parties = Join-Path $env:APPDATA 'Grand Réseau\parties'; New-Item -ItemType Directory -Force $parties | Out-Null
$gz = [System.IO.Compression.GZipStream]::new([System.IO.File]::OpenRead("$PWD\tests\donnees\partie-0.1.0.bin"), [System.IO.Compression.CompressionMode]::Decompress); $out = [System.IO.File]::Create("$parties\p-essai.json"); $gz.CopyTo($out); $out.Close(); $gz.Close()
'{"id":"p-essai","name":"Ancienne partie","region":"strasbourg","regionName":"Strasbourg","diff":"confort","day":3,"money":1000000000,"when":1,"km":100,"lines":1}' | Set-Content "$parties\p-essai.meta.json" -Encoding utf8NoBOM
$empreinte = (Get-FileHash "$parties\p-essai.json").Hash

# 1. à la main : l'installateur doit reconnaître l'ancienne version et la remplacer sans rien demander d'autre
Start-Process $Nouveau
$f = Attendre "la fenêtre de l'installateur" 60 { Fenetre }; Start-Sleep 1; Photo 'essai-installateur.png'; $t = Textes $f; "Installateur : $t"
if ($t -notmatch [regex]::Escape($Depart) -or $t -notmatch $titre) { throw "l'ancienne version n'est pas annoncée" }; if ($t -notmatch $suite) { throw 'boutons dans une autre langue' }
Attendre 'le bouton Suivant' 10 { Appuyer (Fenetre) $suite } | Out-Null
$fin = Attendre "la fin de l'installation" 180 { $w = Fenetre; if ($w) { $x = Textes $w; if ($x -match $bout) { $x } elseif ($x -match 'Destination Folder|Browse|all users|Dossier cible|Parcourir|tous les utilisateurs') { throw "question inutile : $x" } } }
"Fin : $fin"; Photo 'essai-installe.png'; Attendre 'le bouton de fin' 10 { Appuyer (Fenetre) $bout } | Out-Null
"Après mise à jour : $(Installee $Version)"; if ((Dossier) -ne $dir) { throw 'le dossier a changé' }
if ((Get-FileHash "$parties\p-essai.json").Hash -ne $empreinte) { throw 'la partie a été modifiée' }
if (-not (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Grand Réseau.lnk'))) { throw 'le raccourci du bureau a disparu' }
Attendre 'le jeu ouvert à la fin' 40 { Jeu } | Out-Null; Start-Sleep 3; Jeu | Stop-Process -Force; Start-Sleep 2

# 2. l'ancienne partie s'ouvre et ses trains roulent
node tools/essai_app.mjs "$dir\Grand Réseau.exe" --reprendre 'Ancienne partie'; if ($LASTEXITCODE) { throw 'ancienne partie illisible' }

# 3. comme depuis le jeu : silencieux, puis réouverture
Start-Process $Ancien '/S' -Wait; "Retour : $(Installee $Depart)"
node -e "require('./electron/maj.cjs').install(process.argv[1])" $Nouveau
Attendre 'la mise à jour silencieuse' 180 { (Fiches).DisplayVersion -eq $Version -and (Jeu) } | Out-Null; Start-Sleep 4; if (-not (Jeu)) { throw 'le jeu ne se rouvre pas' }
"Depuis le jeu : $(Installee $Version), jeu rouvert"; Jeu | Stop-Process -Force; if (-not (Test-Path "$parties\p-essai.json")) { throw 'la partie a disparu' }
'Mise à jour vérifiée.'
