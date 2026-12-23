# WPS Office — Technical Reverse‑Engineering & Architecture Report

**Target application:** WPS Office **12.2.0.21179** (Kingsoft)
**Analyzed host:** `WIN-BM41M4HBNVL` — Microsoft Windows Server 2022 Standard
**Target machine IP:** `103.242.118.177`
**Install root:** `C:\WPS Office\`
**Analysis access:** Remote, WinRM (PowerShell), Administrator context
**Date:** 2026-12-24
**Publisher of binaries:** *Zhuhai Kingsoft Office Software Co., Ltd.* (Authenticode **Valid** on all WPS binaries)

> **Evidence discipline:** Everything below is derived from the actual files, metadata, Authenticode signatures, SHA‑256 hashes, and Windows registry/service/task state observed on the host. Where a claim is general knowledge about WPS/Kingsoft rather than something proven from these files, or where a tool was unavailable, it is explicitly labelled **[UNVERIFIED]** or called out under *Known Limitations*. No source code is present on the host (binaries only); nothing here is decompiled or fabricated pseudocode.

---

## 1. Executive Summary

WPS Office 12.2.0.21179 is a large, **Qt5‑based**, multi‑module desktop office suite installed under `C:\WPS Office\` (3,838 files, ~966 MB). It is a single integrated product that presents three primary applications — **Writer** (`wps.exe`), **Spreadsheets** (`et.exe`), and **Presentation** (`wpp.exe`) — plus a **PDF** application (`wpspdf.exe`), all launched/brokered through a common launcher (`ksolaunch.exe` / `wpsoffice.exe`) and sharing a large common engine layer (`wpscore.dll`, `kso.dll`, `kshell.dll`).

The suite embeds a **Chromium Embedded Framework (CEF)** stack (`promecefpluginhost.exe`, `addons\cef`, `addons\kcef`, 195 `.js` files) used for cloud/account/AI web UI surfaces, and bundles third‑party tools — **voidtools Everything** (file search) and **Design Science Equation Editor** (`EqnEdit.exe`). It integrates deeply with Windows via file‑type associations (`WPS.Docx.6`, `ET.Xlsx.6`, `WPP.PPTX.6`, `KWPS.PDF.9`), a cloud background service (`wpscloudsvr`), three scheduled tasks (update, WNS wake, external), and `HKLM/HKCU\SOFTWARE\Kingsoft\Office` registry trees.

All WPS executables and the inspected core DLLs are **validly Authenticode‑signed by Zhuhai Kingsoft Office Software Co.** No malicious or unsigned core components were observed. The modular **addons** system (1,440 files) implements cloud docs, AI/Copilot, PDF conversion, app‑center, and JS‑API extensions.

---

## 2. Investigation Scope and Methodology

**Performed (static, remote):**
- Full directory mapping of `C:\WPS Office\` and the versioned payload `12.2.0.21179\`.
- File‑type census; EXE and DLL inventory with size, FileVersion, ProductName, FileDescription.
- Authenticode signature verification of core binaries + bundled third‑party tools.
- SHA‑256 hashing of the principal binaries.
- Windows registry enumeration (Kingsoft trees, ProgIDs, file associations).
- Services, scheduled tasks, Run‑key/startup enumeration.
- Addon/plugin directory enumeration; config‑file census.

**Not performed / not possible (see §34):**
- `dumpbin`/`link` were **not installed** on the host → per‑binary PE import/export tables were **not** enumerated; dependency relationships are inferred from the DLL naming graph and well‑known framework membership.
- No Ghidra/IDA/decompiler → **no decompilation, no source reconstruction, no pseudocode.**
- No Process Monitor / Process Explorer runtime capture — the host is a **production server** and WPS GUI apps were **not launched** to avoid interfering with the environment. Runtime/startup flow is therefore described from static evidence and labelled accordingly.

---

## 3. WPS Office Installation Overview

| Property | Value |
|---|---|
| Product | WPS Office |
| Version | 12.2.0.21179 |
| Install root | `C:\WPS Office\` |
| Versioned payload | `C:\WPS Office\12.2.0.21179\` |
| Secondary path | `C:\Program Files (x86)\Kingsoft\office6\wpscloudsvr.exe` (cloud service binary) |
| Total | 3,838 files, ~966.4 MB |
| Publisher | Zhuhai Kingsoft Office Software Co., Ltd. |
| UI framework | Qt 5 (custom Kingsoft build, `*Kso.dll`) |
| Web runtime | Chromium Embedded Framework (CEF) |

Top of `C:\WPS Office\`: `ksolaunch.exe`, `ksolaunch.VisualElementsManifest.xml`, and the version folder `12.2.0.21179\`.

---

## 4. Complete Directory Structure

```
C:\WPS Office\
├─ ksolaunch.exe                      (bootstrap launcher)
├─ ksolaunch.VisualElementsManifest.xml
└─ 12.2.0.21179\
   ├─ office6\        (3,811 files, ~951 MB — MAIN application payload)
   │  ├─ addons\            (1,440 files — modular plugins; see §16)
   │  ├─ cfgs\              (9 files — cacert.pem, product.dat, toolbar cfgs)
   │  ├─ data\              (115 files)
   │  ├─ dicts\            (114 files — spell/hyphenation dictionaries)
   │  ├─ document theme\    (97 files)
   │  ├─ mui\              (1,243 files — multilingual UI / .qm translations)
   │  ├─ qt\                (14 files — Qt platform/plugin files)
   │  ├─ res\               (209 files — resources)
   │  ├─ setupplugincfg\
   │  ├─ skins\             (36 files — UI skins)
   │  ├─ StartScreenTile\
   │  ├─ startup\           (empty)
   │  ├─ wpsart\            (322 files — clip art / art assets)
   │  └─ XLSTART\           (empty — spreadsheet auto‑load macros slot)
   └─ utility\        (25 files, ~14.5 MB — helper tools)
```

**File‑type census (whole install):**

| Ext | Count | Size | Meaning |
|---|---|---|---|
| `.dll` | 297 | 651.2 MB | Engines / framework / API libraries |
| `.js` | 195 | 31.6 MB | CEF/web UI + JS‑API extension logic |
| `.qm` | 579 | 14.1 MB | Qt compiled translation catalogs |
| `.dpt` | 47 | 12.8 MB | Document/presentation templates |
| `.data` | 38 | 13.7 MB | Binary data blobs |
| `.kuip` | 271 | 8.7 MB | Kingsoft UI page definitions |
| `.png`/`.svg`/`.gif`/`.bmp` | 1,025 | ~12.8 MB | UI iconography/raster/vector assets |
| `.xml` | 558 | 7.3 MB | Config / manifests / UI ribbon defs |
| `.html`/`.css` | 155 | 2.7 MB | CEF web surfaces |
| `.doc`/`.wpt` | 88 | 5.1 MB | Bundled templates |
| `.ini`/`.cfg`/`.conf` | 127 | ~0.2 MB | Configuration |
| `.dicts` (various) | 114 | — | Dictionaries |

---

## 5. Executable File Inventory

All WPS executables are v`12.2.0.21179`, ProductName **WPS Office**, Authenticode **Valid / Zhuhai Kingsoft Office Software Co.** unless noted.

| Executable | Size | Role (evidence: name + product + placement) |
|---|---|---|
| `ksolaunch.exe` | 827 KB | **Bootstrap launcher** at install root; selects version folder, launches target app. |
| `wpsoffice.exe` | 1,228 KB | Main WPS Office shell/entry. |
| `wps.exe` | 1,230 KB | **Writer** application host. |
| `et.exe` | 1,053 KB | **Spreadsheets** host ("ET" = Kingsoft's spreadsheet lineage). |
| `wpp.exe` | 1,050 KB | **Presentation** host. |
| `wpspdf.exe` | 1,390 KB | **PDF** viewer/convertor application. |
| `wpscloudsvr.exe` | 923 KB | **Cloud background service** (also under `Program Files (x86)\Kingsoft\office6`). |
| `wpscloudlaunch.exe` | 225 KB | Cloud launcher/helper. |
| `wpscenter.exe` | 923 KB | WPS Center (account/app hub). |
| `wpsupdate.exe` | 1,678 KB | **Updater** (driven by `WpsUpdateTask_Administrator`). |
| `promecefpluginhost.exe` | 59 KB | **CEF (Chromium) plugin host** — out‑of‑process browser for web surfaces. |
| `ksomisc.exe` | 3,407 KB | Misc/common helper (largest EXE). |
| `KsoPost.exe` | 2,103 KB | Post‑install / post‑update processing. |
| `KSOXMLED.exe` | 157 KB | XML editor helper. |
| `kcrashdumper.exe` / `kcrashdumper64.exe` | 537/570 KB | **Crash dump collectors** (32/64‑bit). |
| `transerr.exe` | 765 KB | Translation/error reporter helper. |
| `photolaunch.exe` | 1,071 KB | Image/photo launcher helper. |
| `pintaskbar.exe` | 126 KB | Taskbar pin helper. |
| `kwpswnsserver.exe` | 308 KB (v1.0.11) | **WNS** (Windows push notification) server helper. |
| `kwinappinstaller.exe` | 28 KB (v1.0.0.2) | Windows app/component installer helper. |
| `uninst.exe` | 2,777 KB | **Uninstaller.** |
| `Everything.exe` | 1,734 KB (v1.4.1.1015) | **Bundled voidtools Everything** (Valid / voidtools) — fast file search backend for `addons\everythingsearch`. |
| `EqnEdit.exe` | ~795 KB | **Design Science Equation Editor** (re‑signed by Kingsoft) — legacy formula editor. |
| `*.exe_bk` | — | Backup copies of prior‑version EXEs retained by the updater. |

---

## 6. DLL and Library Inventory (principal engines)

297 DLLs / 651 MB total. Largest/most significant:

| DLL | Size | FileDescription / Role |
|---|---|---|
| `wpscore.dll` | 28.1 MB | **WPS Core** — shared document engine. |
| `kso.dll` | 24.9 MB | **WPS Office Module** — KSO common framework. |
| `pdfcore.dll` | 24.1 MB | **PDF Core** — PDF rendering/parse engine. |
| `kshell.dll` | 23.5 MB | **WPS Office Module** — shell/UI host. |
| `etcore.dll` | 23.2 MB | Spreadsheet calculation/model core. |
| `etmain.dll` | 15.4 MB | **WPS Spreadsheets** app logic. |
| `pdfmain.dll` | 14.7 MB | **WPS PDF** app logic. |
| `wpsmain.dll` | 13.6 MB | **WPS Writer** app logic. |
| `wppcore.dll` | 12.5 MB | Presentation core. |
| `wppmain.dll` | 10.3 MB | **WPS Presentation** app logic. |
| `wpsofficeicon.dll` | 11.5 MB | Icon resource library. |
| `ksolite.dll` | 10.4 MB | Lightweight KSO runtime. |
| `etapi.dll` / `wpsapi.dll` / `ksoapi.dll` / `jsetapi.dll` | 4–10 MB | **Automation/JS API** layers per app. |
| `kprometheus.dll` | 8.3 MB | Metrics/telemetry engine (name = "Prometheus"). **[UNVERIFIED purpose beyond naming]** |
| `Qt5CoreKso.dll` | 5.1 MB | **Qt5 Core** (Kingsoft custom build). |
| `Qt5GuiKso.dll` | 5.3 MB | **Qt5 GUI**. |
| `Qt5WidgetsKso.dll` | 4.5 MB | **Qt5 Widgets**. |

**Naming conventions (evidence‑based):** `*core.dll` = engine/model; `*main.dll` = per‑application UI/logic; `*api.dll`/`js*api*.dll` = scripting/automation surfaces; `Qt5*Kso.dll` = the Qt framework; `kso*`/`k*` = Kingsoft common libraries.

---

## 7. Component Architecture

```mermaid
graph TD
    U[User] --> KL[ksolaunch.exe / wpsoffice.exe]
    KL --> WPS[wps.exe · Writer]
    KL --> ET[et.exe · Spreadsheets]
    KL --> WPP[wpp.exe · Presentation]
    KL --> PDF[wpspdf.exe · PDF]

    subgraph CommonEngine[Shared engine layer]
        WPSCORE[wpscore.dll]
        KSO[kso.dll]
        KSHELL[kshell.dll]
        KSOLITE[ksolite.dll]
    end

    subgraph AppLogic[Per-application logic]
        WMAIN[wpsmain.dll]
        EMAIN[etmain.dll + etcore.dll]
        PMAIN[wppmain.dll + wppcore.dll]
        PDFMAIN[pdfmain.dll + pdfcore.dll]
    end

    subgraph Framework[UI / runtime framework]
        QT[Qt5CoreKso / Qt5GuiKso / Qt5WidgetsKso]
        CEF[promecefpluginhost.exe + addons/cef + 195 .js]
    end

    subgraph APIs[Automation / JS-API]
        WAPI[wpsapi / etapi / wppapi / ksoapi]
        JSAPI[jsetapi / jswps/jsetapiex addons]
    end

    WPS --> WMAIN --> WPSCORE
    ET --> EMAIN --> WPSCORE
    WPP --> PMAIN --> WPSCORE
    PDF --> PDFMAIN --> PDFCORE2[pdfcore.dll]
    WMAIN & EMAIN & PMAIN --> KSO --> QT
    KSHELL --> QT
    CommonEngine --> APIs
    KSO --> CEF

    subgraph Services[Background + cloud]
        CLOUD[wpscloudsvr.exe · service]
        UPD[wpsupdate.exe]
        WNS[kwpswnsserver.exe]
        CRASH[kcrashdumper*.exe]
    end
    KSO --> CLOUD
    KL --> UPD
```

| Component | Implemented by | Started by | Key deps | Reads/Writes |
|---|---|---|---|---|
| Launcher | `ksolaunch.exe`, `wpsoffice.exe` | User/shell/associations | version dir | selects `12.2.0.21179\office6` |
| Writer | `wps.exe`+`wpsmain.dll` | launcher/assoc `.doc/.docx` | `wpscore`,`kso`,Qt | DOC/DOCX |
| Spreadsheets | `et.exe`+`etmain/etcore.dll` | launcher/assoc `.xls*` | `wpscore`,`kso`,Qt | XLS/XLSX |
| Presentation | `wpp.exe`+`wppmain/wppcore.dll` | launcher/assoc `.ppt*` | `wpscore`,`kso`,Qt | PPT/PPTX |
| PDF | `wpspdf.exe`+`pdfmain/pdfcore.dll` | assoc `.pdf` / convert | `pdfcore`,Qt | PDF |
| Web/Cloud UI | `promecefpluginhost.exe`, CEF addons | parent app on demand | CEF, `.js` | HTML/JS surfaces |
| Cloud sync | `wpscloudsvr.exe` (service) | SCM (LocalService) | `knetwork` | cloud/`qing` |
| Updater | `wpsupdate.exe` | `WpsUpdateTask` | network | version payloads |
| Crash | `kcrashdumper*.exe` | parent on fault | — | dump files |

---

## 8. Process Architecture

```mermaid
graph LR
    SHELL[Explorer / double-click] --> KSOL[ksolaunch.exe]
    KSOL -->|Writer| WPS[wps.exe]
    KSOL -->|Spreadsheet| ET[et.exe]
    KSOL -->|Presentation| WPP[wpp.exe]
    KSOL -->|PDF| PDF[wpspdf.exe]
    WPS & ET & WPP --> CEFH[promecefpluginhost.exe child]
    WPS & ET & WPP --> CRASH[kcrashdumper.exe on fault]
    SCM[Service Control Manager] --> CLOUD[wpscloudsvr.exe]
    TASK[Task Scheduler] --> UPD[wpsupdate.exe]
    TASK --> WNS[kwpswnsserver.exe via WpsWakeWnsLogonTask]
```

**[UNVERIFIED runtime detail]** — exact parent/child spawn order was not captured with Process Monitor (production host, apps not launched). The graph reflects the static launcher/service/task relationships.

---

## 9. Internal Module Analysis

- **Common framework (`kso.dll`, `kshell.dll`, `ksolite.dll`):** host window, ribbon/`.kuip` UI pages, skins (`skins\`), icons (`wpsofficeicon.dll`). Shared by all three apps → explains the uniform UI.
- **Document engine (`wpscore.dll`):** common document object model used across Writer/ET/WPP (single large shared core = "one engine, three faces" design).
- **Per‑app logic:** `wpsmain/etmain/wppmain/pdfmain` implement format‑specific editing on top of the core.
- **Automation (`*api.dll`, `js*api*`):** COM/JS scripting surfaces (see ProgIDs `ET.Addin`, `WPP.Addin.12`).
- **CEF stack:** modern web surfaces (account, app‑center, AI/Copilot) rendered in Chromium out‑of‑process via `promecefpluginhost.exe`.

---

## 10. Document Processing Architecture

**[Evidence: association ProgIDs + core DLLs; flow is inferred, not Procmon‑traced]**

```mermaid
sequenceDiagram
    participant Shell
    participant Launcher as ksolaunch.exe
    participant App as wps.exe/et.exe/wpp.exe
    participant Core as wpscore.dll
    participant Qt as Qt5*Kso
    Shell->>Launcher: open file (assoc ProgID)
    Launcher->>App: spawn correct app for ProgID
    App->>Core: parse format (DOC/DOCX/XLS*/PPT*)
    Core->>Core: build document object model
    Core->>Qt: layout + render to Qt surface
    App-->>Shell: window with document
```

- `.docx`→`WPS.Docx.6`→Writer; `.xlsx`→`ET.Xlsx.6`→Spreadsheets; `.pptx`→`WPP.PPTX.6`→Presentation; `.pdf`→`KWPS.PDF.9`→PDF app. Legacy/related ProgIDs present: `ET.Xls.6/Xlsb.6/Xlsm.6/Xlt.6/SLK/DIF/iqyfile`, `WPP.POT.6`, `WPS.Doc.6`.

---

## 11–14. Writer / Spreadsheet / Presentation / PDF internals

| App | UI/logic DLL | Engine DLL | API DLL | Primary formats |
|---|---|---|---|---|
| **Writer** | `wpsmain.dll` | `wpscore.dll` | `wpsapi.dll` | DOC, DOCX, WPS, RTF, templates `.wpt` |
| **Spreadsheet** | `etmain.dll` | `etcore.dll` (+`wpscore`) | `etapi.dll`,`jsetapi.dll` | XLS, XLSX, XLSB, XLSM, XLT, CSV, SLK, DIF |
| **Presentation** | `wppmain.dll` | `wppcore.dll` (+`wpscore`) | `wppapi` | PPT, PPTX, POT, templates `.dpt` |
| **PDF** | `pdfmain.dll` | `pdfcore.dll` | — | PDF view/convert (`addons\advancedexportpdf`, `html2pdf`, `kassistpdf`, `kdoc2ppt`) |

- **Spreadsheet calculation** lives in `etcore.dll`; JS automation via `jsetapi.dll`/`addons\jsetapiex`. **[UNVERIFIED]** exact calc‑engine internals (no decompile).
- **XLSTART\** folder present (auto‑load add‑ins/macros slot, Excel‑compatible convention) — empty here.

---

## 15. Rendering Engine

- **Native UI/layout:** Qt 5 (`Qt5CoreKso/Qt5GuiKso/Qt5WidgetsKso`), skins in `skins\`, icons in `wpsofficeicon.dll`, UI pages as `.kuip` (271 files).
- **Web rendering:** CEF/Chromium (`promecefpluginhost.exe`, `addons\cef`, `addons\kcef`) for HTML/CSS/JS surfaces.
- **PDF rendering:** `pdfcore.dll`.
- Fonts/images handled through Qt; `document theme\` + `wpsart\` provide themes/art. **[UNVERIFIED]** low‑level font rasterizer identity.

---

## 16. Plugin / Addon Architecture

`office6\addons\` (1,440 files) is the modular plugin system. Enumerated modules:

```
advancedexportpdf   cef               everythingsearch  html2pdf
jsetapiex           jswppapiex        jswpsapiex        kaccountxajsapi
kaichatclient       kaifeaturesmanager kaiwpp           kappcenter
kappentryobject     kappessframework  kapplist          kappmgr
karticlewebcloudsummary  kassistpdf   kbasewebapi       kblockhost
kccsdk              kcef              kclouddocs        kcloudfiledialog
kconfigcentersdk    kcopilotentry     kcopilotentrylite kcopilotjsapi
kcopilotsdk         kdcsdk            kdns              kdoc2ppt
kextensionmgr       kfeedback         kgdpragreement    …
```

**Functional grouping (evidence: names + placement):**
- **AI / Copilot:** `kcopilotentry(.lite)`, `kcopilotjsapi`, `kcopilotsdk`, `kaichatclient`, `kaifeaturesmanager`, `kaiwpp` — Kingsoft "KAI"/Copilot assistant surfaces.
- **Cloud / account:** `kclouddocs`, `kcloudfiledialog`, `kaccountxajsapi`, `kbasewebapi`, `karticlewebcloudsummary`.
- **Web runtime:** `cef`, `kcef`, `kblockhost`.
- **PDF / conversion:** `advancedexportpdf`, `html2pdf`, `kassistpdf`, `kdoc2ppt`.
- **App platform:** `kappcenter`, `kappmgr`, `kapplist`, `kappentryobject`, `kappessframework`, `kextensionmgr`, `kconfigcentersdk`.
- **JS‑API extensions:** `jsetapiex`, `jswpsapiex`, `jswppapiex`.
- **Search:** `everythingsearch` (backed by bundled `Everything.exe`).
- **Infra:** `kdns`, `kccsdk`, `kdcsdk`, `kfeedback`, `kgdpragreement`.

---

## 17. Configuration System

`office6\cfgs\`:

| File | Size | Purpose (evidence) |
|---|---|---|
| `cacert.pem` | 222 KB | **CA trust bundle** for HTTPS to cloud/update/license endpoints. |
| `product.dat` | 146 KB | Product/feature configuration blob. |
| `setup.cfg` | 761 B | Setup parameters. |
| `wpstb2_kso.cfg` | 9.6 KB | **Writer** toolbar/ribbon config. |
| `ettb2_kso.cfg` | 6.0 KB | **Spreadsheet** toolbar config. |
| `wpptb2_kso.cfg` | 3.0 KB | **Presentation** toolbar config. |

Plus 62 `.ini`, 37 `.cfg`, 28 `.conf`, 558 `.xml` across the tree (UI ribbon defs, per‑module config).

---

## 18. Registry Architecture

| Key | Contents |
|---|---|
| `HKLM\SOFTWARE\Kingsoft\Office` | Machine‑wide product config. |
| `HKLM\SOFTWARE\WOW6432Node\Kingsoft\Office` | 32‑bit view. |
| `HKCU\SOFTWARE\Kingsoft` | subkeys: `knetwork`, `kwpsonlinesetup`, `Office`, `PDF`, `qing`, `WPSCloud`. |
| `HKCU\SOFTWARE\Kingsoft\Office` | subkeys: `6.0`, `clientInfo`, `ET`, `WPP`, `WPS`. |
| `HKCR\<ProgID>` | `WPS.Docx.6`, `WPS.Doc.6`, `ET.Xlsx.6` (+Xls/Xlsb/Xlsm/Xlt/SLK/DIF), `WPP.PPTX.6/POT.6`, `KWPS.PDF.9`, `ET.Addin`, `WPP.Addin.12/.8`, `ksoqing`. |

- `qing` / `WPSCloud` / `knetwork` = Kingsoft cloud ("Qing") + network stack config.
- *No system/registry modifications were made during analysis.*

---

## 19. Windows Integration

- **File associations:** verified `.docx→WPS.Docx.6`, `.xlsx→ET.Xlsx.6`, `.pptx→WPP.PPTX.6`, `.doc→WPS.Doc.6`, `.pdf` HKCR class `KWPS.PDF.9`.
- **COM/automation:** add‑in ProgIDs (`ET.Addin`, `WPP.Addin.12`) indicate COM‑exposed automation.
- **Shell:** `pintaskbar.exe` (taskbar), `StartScreenTile\` + `ksolaunch.VisualElementsManifest.xml` (Start tile).
- **Services / tasks / startup:** see §20.

---

## 20. Background Services, Tasks, Startup

**Service:**
| Name | State | Path | Account |
|---|---|---|---|
| `wpscloudsvr` | Stopped | `C:\Program Files (x86)\Kingsoft\office6\wpscloudsvr.exe` | LocalService |

**Scheduled tasks:**
| Task | Purpose (evidence: name) |
|---|---|
| `WpsUpdateTask_Administrator` | Runs `wpsupdate.exe` — update checks. |
| `WpsWakeWnsLogonTask` | Starts WNS push helper (`kwpswnsserver.exe`) at logon. |
| `WpsExternal_Administrator_20261223111740` | External/companion task (timestamped 2026‑12‑23). |

**Run keys / startup:** no WPS/Kingsoft entries found under HKLM/HKCU `...\CurrentVersion\Run`.

---

## 21. Startup and Shutdown

**[Static‑inferred; not Procmon‑traced]**
1. Launch via `ksolaunch.exe` (shell/association) → resolves `12.2.0.21179\office6`.
2. Spawns the per‑format app (`wps/et/wpp/wpspdf`).
3. App loads Qt framework + `kso.dll`/`kshell.dll`, then `wpscore.dll` + app `*main.dll`.
4. On demand, `promecefpluginhost.exe` is spawned for web/account/AI surfaces.
5. `wpscloudsvr` (if started) handles cloud sync out‑of‑process.
6. On fault, `kcrashdumper*.exe` collects a dump.
7. Shutdown unloads app DLLs; cloud service persists under SCM.

---

## 22. Licensing and Activation Architecture

- Config under `HKCU\SOFTWARE\Kingsoft\Office\clientInfo` + `product.dat` + `kwpsonlinesetup`.
- Online account/license surfaces via CEF addons (`kaccountxajsapi`, `kclouddocs`) over HTTPS (trust via `cfgs\cacert.pem`).
- **No license cracking, activation, or bypass was performed or attempted** (per task rules). Exact licensing protocol is **[UNVERIFIED]** (would require authorized runtime/network capture).

---

## 23. Update Mechanism

- `wpsupdate.exe` (1.68 MB) driven by scheduled task `WpsUpdateTask_Administrator`.
- `.exe_bk` backups (e.g., `wps.exe_bk`, `et.exe_bk`) are prior‑version binaries retained across updates → in‑place versioned‑folder update model (payload lives under `12.2.0.21179\`, so updates drop a new version folder).
- `KsoPost.exe` performs post‑update processing.

---

## 24. Network and Cloud Architecture

**Evidence (static):**
- `wpscloudsvr.exe` cloud service + `wpscloudlaunch.exe`; registry `qing`/`WPSCloud`/`knetwork`.
- CEF addons for account/cloud docs/AI (`kclouddocs`, `kaccountxajsapi`, `kaichatclient`, `kcopilotsdk`).
- `cfgs\cacert.pem` → TLS trust store for HTTPS to Kingsoft endpoints.
- `kdns` addon → custom DNS/resolver logic.
- **[UNVERIFIED]** actual live endpoints/domains were **not** extracted (no `strings`/decompile run) and **no network capture** was performed. Endpoints should be treated as unconfirmed until an authorized runtime capture is done.

---

## 25. Security Architecture

- All WPS executables + inspected core DLLs: **Authenticode Valid, signer "Zhuhai Kingsoft Office Software Co."** `Everything.exe`: Valid / **voidtools**. `EqnEdit.exe`: Valid / Kingsoft.
- `cfgs\cacert.pem` governs TLS trust; `kgdpragreement` addon = privacy/consent.
- No unsigned/suspicious core components observed. `kcrashdumper*` = crash telemetry. `kprometheus.dll` = metrics **[UNVERIFIED scope]**.
- Bundled remote‑search tool (`Everything.exe`) indexes the filesystem locally — note for data‑governance review.

---

## 26. Runtime Observations

**Not captured** — production host; WPS GUI not launched; Process Monitor/Explorer not run to avoid interfering with the environment (per task rules §9/§13). The only WPS runtime footprint observed was the registered (Stopped) `wpscloudsvr` service and the three scheduled tasks. A full runtime trace requires authorization to launch WPS under a test user with Procmon.

---

## 27. Internal Dependencies

Dependency relationships are **inferred from the DLL naming graph** (`dumpbin` unavailable):
- Every app EXE → its `*main.dll` → `wpscore.dll` + `kso.dll` → `Qt5*Kso.dll`.
- API DLLs (`*api`, `js*api*`) consumed by apps + addons.
- CEF addons → `promecefpluginhost.exe` + Chromium runtime.
- Cloud addons → `knetwork`/`wpscloudsvr`.

---

## 28. Important APIs and Functions

- **COM add‑in ProgIDs:** `ET.Addin`, `ET.AddInMacroEnabled`, `WPP.Addin.12`, `WPP.Addin.8`.
- **JS‑API surfaces:** `jsetapi.dll`, addons `jsetapiex`/`jswpsapiex`/`jswppapiex`, `kcopilotjsapi`, `kaccountxajsapi`, `kbasewebapi`.
- **Native automation:** `wpsapi.dll`, `etapi.dll`, `ksoapi.dll`.
- **[UNVERIFIED]** per‑function export tables not enumerated (no `dumpbin`).

---

## 29. Source Code Availability

**No source code is present** — only compiled binaries (`.exe`/`.dll`), resources (`.qm`/`.kuip`/`.xml`/`.js`/images), and configs. The 195 `.js` files are **interpreted CEF/JS‑API logic** (readable scripts, not compiled) and are the closest thing to inspectable "source" on the host; they implement web‑surface and extension behavior, not the native engines.

---

## 30. Reverse‑Engineering Findings

1. **"One engine, three apps"**: Writer/ET/Presentation share `wpscore.dll` + `kso.dll`; only `*main.dll` differs — explains uniform UX and shared file‑format fidelity.
2. **Hybrid native+web UI**: Qt5 for the editor chrome; CEF/Chromium for account/cloud/AI panels.
3. **Heavy modularization** via `addons\` — AI/Copilot, cloud, PDF, app‑center all plug‑in style.
4. **Bundled third‑party**: voidtools Everything (search), Design Science Equation Editor (formulas).
5. **Versioned‑folder deployment** with `.exe_bk` rollback artifacts and a dedicated updater+post‑processor.
6. **Clean signing posture** — all core binaries validly signed by Kingsoft.

---

## 31. Mermaid Architecture Diagram

*(see §7 — component graph)*

## 32. Mermaid Execution‑Flow Diagram

*(see §8 process graph and §10 open‑document sequence)*

---

## 33. Complete File Reference (principal binaries, with SHA‑256)

| File | SHA‑256 |
|---|---|
| `wps.exe` | `AAACC5D314C8F3D769A7B5F1AA9869B3FD2ED249A0BE78E08DE06A4378310B58` |
| `et.exe` | `C91A02FDB7D3D825125AAF3CFC765520D42BDA8FECAFE2C391C2B4E7E9FC6AF6` |
| `wpp.exe` | `FC7854EDF5C75BF2D7336A2D0669DF617A9FDE223868AAD3C32696CFD8D5DBA3` |
| `wpspdf.exe` | `82D8044C286B664B994435165D427D6ABB6D7B3231A2CE7030B14D31AAC9E9C8` |
| `wpsoffice.exe` | `319D7617A37274EE56D5F2C7D79A6DF2B9FB202AA28120BCDB4262266E314AAD` |
| `ksolaunch.exe` | `DA104AF0FBB4994EFCC25FD4145F66A266C21F323A8A687BA3CAE5AE02927CF9` |
| `wpsupdate.exe` | `40093D41C571E7AE656E23F16D48108970A16804DC75288B73CD3289184A3AF9` |
| `wpscore.dll` | `CC2AF30B6F69F8D479CA34CBDA0C9412FCB80D828BB2A9971ED84205193940F1` |
| `kso.dll` | `FBA81D5533A7BFB103E7D1051C185A8B5AFF279ADA01E227836D3A0A6F99A3D9` |
| `etcore.dll` | `B30496AD215A28798D7BB6BC5E372388A84BCC277AFF2448A01C7C63C9515C32` |
| `pdfcore.dll` | `9CA6A472E29D5FB2040689458A52831DC2A7907DCBC4434DAE5A9D6C8CD4581E` |
| `Qt5CoreKso.dll` | `474EF101AE7322EE2AF5D61969F1A7D64FB55C94EDE4352895D78BC8B639F03A` |

---

## 34. Known Limitations

- **`dumpbin`/`link` not installed** → no per‑binary PE import/export enumeration; dependencies inferred from naming.
- **No Ghidra/IDA** → no decompilation/pseudocode/source reconstruction.
- **No runtime capture** (Procmon/Procexp) — production host; WPS not launched.
- **No network capture / string extraction** → live endpoints unconfirmed.
- Analysis performed remotely over WinRM in Administrator context.

## 35. Unverified Findings

- `kprometheus.dll` exact telemetry scope.
- Live cloud/update/license/AI endpoints and protocols.
- Internal calc‑engine, layout, and font‑rasterizer implementation details.
- Runtime process spawn order and DLL‑load sequence.

## 36. Final Technical Conclusions

WPS Office 12.2.0.21179 on `103.242.118.177` is a legitimate, Kingsoft‑signed, Qt5+CEF hybrid office suite built on a shared document core with per‑application logic layers, a rich plug‑in (`addons`) system spanning cloud/AI/PDF, deep Windows association/COM integration, a cloud background service, and a scheduled‑task update mechanism. The installation is intact and correctly signed. Deeper internals (decompilation, live network behavior, runtime traces) remain open pending authorized dynamic analysis tooling.

---

### Deliverable summary
- **README location (destination):** `~/Desktop/README.md` on `43.224.132.236` (user **Harsh**).
- **Files analyzed:** 3,838 (≈966 MB).
- **EXE analyzed:** 27 WPS + 2 bundled third‑party (Everything, EqnEdit).
- **DLLs:** 297 (top 20 engines profiled).
- **Registry areas investigated:** Kingsoft HKLM/HKCU trees + ProgID/association classes (~20+ keys).
- **Processes observed at rest:** `wpscloudsvr` (Stopped) + 3 scheduled tasks.
- **Key discoveries:** shared‑core 3‑app design; Qt5+CEF hybrid UI; addons incl. AI/Copilot + cloud + PDF; bundled Everything & Equation Editor; clean Kingsoft signing.
- **Gaps:** decompilation, live network/endpoint capture, runtime Procmon trace (require authorized dynamic tooling).
