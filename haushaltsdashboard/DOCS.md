# Einrichtung

Die App startet ohne persönliche Daten. Zugriff ausschließlich über die
Home-Assistant-Weboberfläche (Ingress). Der erste bestätigte HA-Benutzer wird
Besitzer. Weitere Benutzer müssen von ihm ausdrücklich freigegeben werden.

## Zugriff auf die Bankverwaltung

Unter **Mehr → Bankverbindung** siehst du deine Rolle. Die App erkennt dich an der Benutzerkennung, die Home Assistant beim Öffnen übermittelt. Alle Geräte mit derselben Kennung haben dieselbe Rolle. Die Eigentümerrolle in Home Assistant ist davon unabhängig.

### Bankverwalter ab 0.24.0

1. Öffne am Smartphone **Mehr → Bankverbindung → Benutzer auf zwei Geräten vergleichen**. Merke dir die letzten sechs Zeichen deiner Kennung.
2. Öffne als Dashboard-Besitzer am Desktop **Mehr → Bankverbindung → Benutzer & Rollen**. Bereits freigegebene Benutzer stehen in der Liste. Für neue Benutzer öffne zuerst **Benutzer hinzufügen oder entfernen** und speichere den Zugriff.
3. Wähle beim passenden Benutzer **Bankverwalter** und tippe auf **Rolle speichern**. Bei gleicher Endung mehrerer Benutzer zeigt die App auch die vollständigen Kennungen an. Prüfe in diesem Fall vor der Vergabe, welche Kennung zum gewünschten Benutzer gehört.
4. Öffne die Bankseite am Smartphone erneut. Unter der Rolle **Bankverwalter** führt **Zu den Zusatzkonten** zur Kontowahl. Vorhandene Konten bleiben verbunden.

| Funktion | Mitglied | Bankverwalter | Besitzer |
| --- | --- | --- | --- |
| Gemeinsame Finanzen einsehen und bearbeiten | Ja | Ja | Ja |
| Konten verbinden, Freigaben erneuern, Salden und Umsätze abrufen | Nein | Ja | Ja |
| Konten trennen, Abrufintervall und Kurse verwalten | Nein | Nein | Ja |
| Benutzer, Rollen, Verbindungsschlüssel und Push-Einstellungen verwalten | Nein | Nein | Ja |

Der Besitzer kann die Rolle jederzeit wieder auf **Mitglied** setzen. Neue Bankabrufe durch diesen Benutzer sind dann sofort gesperrt. Bereits eingerichtete Konten bleiben für den Haushalt verbunden und der automatische Abruf läuft nach den bisherigen Einstellungen weiter. Noch nicht abgeschlossene Freigaben dieses Benutzers werden verworfen. Entfernst du eine Benutzerkennung aus der Zugriffsliste, endet auch die Bankberechtigung. Bei erneuter Aufnahme startet der Benutzer wieder als Mitglied.

Das Update übernimmt alle bestehenden Freigaben. Es erteilt keine zusätzlichen Bankrechte. Die Rollen liegen im privaten App-Speicher und sind von der gemeinsamen JSON-Sicherung getrennt.

## Schrittfolge

1. Vorhandene JSON-Sicherung im Dashboard über **Mehr → Sicherung laden** importieren und Datenübernahme bestätigen.
2. Application ID, registrierte HTTPS-Rücksprungadresse mit `/api/webhook/<lange-id>`
   und die Haushaltskonto-IBAN eintragen und speichern.
3. Privaten PEM-Schlüssel direkt in der App hinterlegen und prüfen.
4. Zusätzliche Integration `haushalt_bank_callback` separat installieren bzw.
   aktualisieren und auf die interne Adresse dieser App konfigurieren.
5. Den in der App angezeigten Verbindungsschlüssel in der Integration eintragen.
6. Genaue Bank auswählen, Freigabe durchführen, ein EUR-Haushaltskonto wählen.
7. Ersten Import und mögliche Überschneidungen prüfen.

Bei der neuen Installation einer noch nicht vorhandenen Haushaltsauswertung kann
die leere Datenbasis bestätigt werden. Die ersten Bankumsätze oder CSV-Buchungen
füllen anschließend die Monatsansichten.

Eine Production-Anwendung bei Enable Banking wird über das Verknüpfen eigener
Konten aktiviert. Zusätzlich benötigt diese App ihre eigene API-Freigabe.
Der private Schlüssel, Bank-PINs und TANs gehören niemals in Git oder in einen Chat.

## Zusatzkonten und Depots ab 0.23.0

### Trade-Republic-Cash ab 0.24.2

Wenn Trade Republic den Betrag des Verrechnungskontos als **Sonstiger Saldo (OTHR)** meldet und kein aktueller Buchsaldo vorliegt, verwendet die App den gültigen Eurobetrag als **Cash**. Ein aktueller Buchsaldo hat Vorrang. Ein älterer Stand ersetzt keinen neueren. Bei anderen Banken bleibt OTHR eine Zusatzinformation.

Beim Update übernimmt die App einen passenden Wert aus dem letzten Abruf von 0.24.1. Die Einstellung **Zum Vermögen zählen** bleibt erhalten. Unter **Vermögen → Trade Republic** siehst du den Betrag und das Datum. Prüfe bei einer manuell angelegten Position, ob sie dieses Guthaben bereits enthält. Erfasse beim Depot nur die Wertpapiere. Die App verändert keine manuell angelegten Positionen und keine gespeicherten historischen Vermögensstände.

### Weitere Kontostände ab 0.24.1

Öffne **Bankverbindung → Zusatzkonten** und wähle nach dem Update einmal **Abrufen**. Wenn kein aktueller gebuchter Saldo vorliegt, siehst du unter **Weitere Kontostände der Bank** die jüngsten auswertbaren Eurobeträge je Saldoart. Ein Beispiel ist der erwartete Saldo (XPCD). Der angezeigte Wert kann vom Cash-Bestand in der Banking-App abweichen. Fehlt der Stichtag, kennzeichnet die App das Abrufdatum. Die Diagnose nennt auch Saldoarten, für die kein gültiger Eurobetrag mit passendem Datum vorliegt.

Unter **Vermögen** öffnest du das Konto, um die einzelnen Angaben zu sehen. Für die Summe verwendet die App den letzten gültigen Buchsaldo oder bei Trade Republic den oben beschriebenen Cash-Bestand. Sie addiert die weiteren Angaben weder untereinander noch zum gebuchten Saldo. Aus einzelnen Umsätzen lässt sich ohne Anfangsbestand kein verlässliches Guthaben bestimmen.

Bei **EXPIRED_SESSION** ist die Sitzung abgelaufen, auch wenn die ursprünglich zugesagte Freigabe noch länger laufen sollte. Wähle **Erneuern** und bestätige anschließend das bisherige Konto. Die lokal gespeicherten Umsätze bleiben erhalten. Bis dahin pausieren die automatischen Abrufe dieses Kontos.

### Abruf prüfen ab 0.24.0

Öffne **Bankverbindung → Zusatzkonten** und wähle beim betroffenen Konto einmal **Abrufen**. Unter **Letzter Abruf** sehen Besitzer und Bankverwalter getrennte Hinweise zu Saldo und Umsätzen. Die App zeigt den abgefragten Zeitraum, bekannte Fehlercodes und, soweit vorhanden, den HTTP-Status. Ältere Fehlversuche lassen sich nach dem Update nicht rückwirkend auswerten. Bei einem Abruflimit warte bis zum nächsten regulären Abruf.

**Noch kein erfolgreicher Umsatzabruf** bedeutet, dass die App bisher keine vollständige Umsatzliste übernehmen konnte. Bei einem erfolgreichen Abruf ohne Buchungen zeigt sie den Zeitpunkt und die Zahl der gespeicherten Umsätze an. Ist nur ein verfügbarer Betrag vorhanden, steht er separat auf der Bankseite. Er kann einen Kreditrahmen oder Vormerkungen berücksichtigen. Die App rechnet solche verfügbaren Beträge (ITAV und CLAV) nicht ins Vermögen ein.

Bei neuen oder erneuerten Zusatzkonten bittet die App ausdrücklich um Lesezugriff auf Salden und Umsätze. Meldet Enable Banking beim manuellen Abruf eine Zugriffsverweigerung, kann die App zusätzlich die bestehende Sitzung prüfen. Sie wiederholt dabei keine Umsatz- oder Saldoabfrage. Wenn die Sitzung abgelaufen ist oder die Freigabe den benötigten Zugriff ausdrücklich ausschließt, wähle **Erneuern**. Ein fehlender Zeitstempel allein ist kein Grund, das Konto zu trennen.

### Automatische Kontostände ab 0.23.1

Wenn Trade Republic und Consorsbank unter **Bankverbindung → Zusatzkonten** mit gültiger Freigabe stehen, bleiben diese Verbindungen nach dem Update erhalten. In Schritt 6 wählst du den automatischen Abruf alle 12 oder 24 Stunden. Mit **Alle Konten aktualisieren** kannst du das Haushaltskonto und die Zusatzkonten sofort gemeinsam abrufen. Für jedes Konto gilt eine Minute Abstand zwischen zwei Abrufen. Unter **Vermögen** siehst du die letzten berücksichtigten Kontostände. Dafür brauchst du keine manuelle Position und keine Kursquelle.

Bei Zusatzkonten fragt die App Saldo und Umsätze unabhängig voneinander ab. Wenn die Umsatzliste ausfällt, kann trotzdem ein aktueller Kontostand erscheinen. Bei fehlendem oder älterem Saldo bleibt der letzte gültige Stand mit Hinweis erhalten. Die Bankseite zeigt getrennt, wann der Saldo und wann die Umsätze abgerufen wurden.

Falls eine Bank nur im Enable-Banking-Portal verknüpft ist, braucht das Dashboard eine eigene Freigabe für diese Bank. Die [Enable-Banking-Schnittstelle](https://enablebanking.com/docs/api/reference/) setzt für den Abruf eine bereits autorisierte Sitzung und eine Kontokennung voraus. Eine Liste aller im Portal verknüpften Konten kann die App über den Anwendungsschlüssel allein nicht abrufen.

### Ein weiteres Konto verbinden

1. Öffne **Mehr → Vermögen → Bankkonten verwalten** als Besitzer oder Bankverwalter. Dein bisheriges Haushaltskonto bleibt eingerichtet.
2. Lade unter **Zusatzkonten** die Bankenliste. Suche zum Beispiel nach **Trade Republic** oder **Consorsbank**. Die Bank muss bei Enable Banking für deine Anwendung und dein Konto verfügbar sein. Prüfe bei Bedarf die Verknüpfungen im Control Panel.
3. Wähle **Zusatzkonto verbinden → Bankfreigabe öffnen**. Gib Bankzugang und TAN nur im Freigabeablauf ein. Kehre danach zur App zurück und wähle **Freigabe prüfen**.
4. Wähle ein freigegebenes EUR-Konto. Die App benötigt eine IBAN oder eine stabile Kontokennung. Bestätige, dass alle freigegebenen Dashboard-Nutzer Saldo und Umsätze sehen dürfen. Wenn du das Guthaben bereits von Hand erfasst hast, deaktiviere **Saldo zum Vermögen zählen** oder entferne die doppelte manuelle Position.
5. Wähle **Konto übernehmen**. Bei aktiver Automatik beginnt der erste Abruf sofort. Bei ausgeschalteter Automatik wähle **Abrufen**. Für ein weiteres Konto wiederholst du die Freigabe. Unter **Vermögen** öffnet ein Tipp auf das Konto dessen Umsätze mit Monatsfilter.

Die automatische Abfrage folgt dem Intervall aus Schritt 6 der Bankeinrichtung. Jede Freigabe lässt sich einzeln erneuern. Der Besitzer kann sie auch entfernen. **Erneuern** prüft die Kontokennung und erhält die bisherigen Umsätze. **Entfernen** löscht die lokale Umsatzliste dieses Zusatzkontos und fordert den Widerruf an. Bei einer Fehlermeldung widerrufe die Freigabe auch bei der Bank. Bereits gesicherte Vermögenssummen bleiben erhalten.

Das Vermögen verwendet gebuchte EUR-Salden (ITBD oder CLBD) und bei Trade Republic ersatzweise den Cash-Bestand (OTHR). Ein negativer Saldo zählt als Schuld. Bei fehlendem Saldo zeigt die App den letzten verfügbaren Stand mit einem Hinweis an. Ohne bisherigen Stand bleibt das Konto aus der Summe heraus. Die Verlaufsgrafik beginnt bei einer geänderten Kontoauswahl einen neuen Vergleich.

Die Haushaltsplanung und die Budgets beziehen sich weiterhin auf das Haushaltskonto. Die App erkennt eine Umbuchung beim Abruf, wenn die Gegen-IBAN zu einem verbundenen eigenen Konto gehört. Bereits geprüfte und manuell zugeordnete Buchungen behalten ihre Buchungsart. Bei fehlender IBAN kannst du die Art im Haushaltskonto selbst auf **Umbuchung** setzen. Gleiche Beträge allein führen zu keiner Zuordnung.

Die Banken liefern unterschiedlich viele Angaben. Bei Trade Republic können Empfänger und Verwendungszweck fehlen. Zinsen und Dividenden sind Hinweise aus den verfügbaren Buchungstexten. Für steuerliche Auswertungen verwende die Abrechnungen deiner Bank.

### Depot mit optionalen Kursen

Die Bankfreigabe liefert keine Wertpapierbestände. Die Depotfunktion lässt sich auch ohne Bankfreigabe nutzen.

- Unter **Vermögen → Hinzufügen → ETF & Depot** kannst du ein ganzes Depot von Hand pflegen oder jedes Wertpapier einzeln anlegen. Erfasse jede Anlage nur einmal. Das Verrechnungskonto zählt separat.
- Für automatische Bewertungen aktiviere als Besitzer unter **Bankkonten verwalten → Kurse in Euro** das Börsenkürzel mit Handelsplatz, beispielsweise `EUNL.DE`. Vergleiche das Symbol mit deiner Abrechnung. Die App akzeptiert nur EUR-Kurse.
- Wähle bei der Position Depotbank, Kursquelle und Stückzahl. Nach Käufen, Verkäufen oder Aktiensplits musst du die Stückzahl und bei Bedarf den Einstandswert anpassen. Die Monatsänderung vergleicht den Kurs mit dem letzten verfügbaren Schlusskurs vor Monatsbeginn. Sie berücksichtigt weder deine Kaufzeitpunkte noch Ausschüttungen.
- Wenn du den Ersatzwert leer lässt, übernimmt die App beim Anlegen den errechneten Wert. Bei einem Ausfall verwendet sie den letzten Kurs bis zu zehn Tage lang. Danach oder nach einer Deaktivierung gilt der gespeicherte Ersatzwert. Prüfe diesen Wert regelmäßig.
- Für jedes aktivierte Kürzel fragt der Server Yahoo Finance alle zwölf Stunden separat vom Bankimport ab. Yahoo sieht das Börsenkürzel und die öffentliche IP-Adresse. Die Abfrage enthält keine Stückzahl, Zugangsdaten oder Kontodaten. Die Kurse können verspätet sein und die Schnittstelle kann sich ändern. Unter **Kurse in Euro → Deaktivieren** beendest du die Abfrage auch nach dem Löschen einer Position.

Die JSON-Sicherung enthält manuelle Depotpositionen samt Stückzahlen, zugeordneten Kürzeln, Ersatzwerten und gespeicherten Vermögenssummen. Die Zusatzkonten mit ihren Umsatzlisten, Freigaben und der automatische Kursabruf liegen separat im privaten App-Speicher. Für die vollständige Sicherung nutze ein geschütztes Home-Assistant-Backup der App. Bewahre beide Sicherungsarten vertraulich auf.

## Auswahlmenüs ab 0.22.0

Tippe auf ein Auswahlfeld, um die Optionen zu öffnen. Auf dem Handy erscheint
die Liste am unteren Bildschirmrand. Am Computer öffnet sie sich mittig.
Ein Häkchen kennzeichnet die aktuelle Auswahl. Mit **×** oder **Esc** kannst
du die Liste schließen, ohne etwas zu ändern.

Ab acht Einträgen kannst du die Liste durchsuchen. Kategorien, Logos und
Banken haben auch bei kürzeren Listen ein Suchfeld. Für „Bücher“ genügt
beispielsweise „bucher“. Bei einem einzelnen Treffer übernimmt **Enter**
die Auswahl. Mit den Pfeiltasten wechselst du zwischen Einträgen.

- **Bankverbindung & Import** lädt die Banken über **Bankenliste laden**.
  Öffne anschließend **Bank**, um nach dem Namen zu suchen.
- **Serien prüfen** erlaubt weiterhin neue Kategorien. Tippe den Namen ein
  oder öffne mit dem Pfeil die vorhandenen Kategorien.
- **Logos prüfen** zeigt die Bilder neben den Anbieternamen. Erst
  **Speichern** übernimmt die Zuordnungen für den Haushalt.

## Daten

Das private `/data` enthält Finanzen, Konfiguration und Bank-Sitzung. Es bleibt
bei Updates derselben App erhalten. JSON-Sicherungen aus dem Dashboard enthalten
Finanzen, Kategorien und Monatswerte, aber keine PEM-Schlüssel, Sitzungen oder
Benutzerfreigaben. Anzeigenamen können in der App angepasst werden.

## Serien prüfen

Unter **Buchungen → Serien prüfen** erscheinen Euro-Abbuchungen über alle Monate.
Die Liste zeigt regelmäßige Folgen zuerst. Im Suchfeld kannst du nach Empfänger,
Betrag oder Verwendungszweck suchen. Die Erkennung läuft lokal im Dashboard.

1. Wähle den Empfänger mit dem passenden Betrag. Bei mehreren Zahlungsarten zum
   gleichen Betrag kannst du ein Stichwort aus dem Verwendungszweck eintragen
   oder eines der wiederkehrenden Wörter antippen. Prüfe danach die Auswahl.
2. Wähle eine Kategorie oder tippe einen neuen Namen ein. Ein eindeutiger
   manueller Eintrag kann die Kategorie und den Fixkostenstatus vorgeben.
   Manuell bearbeitete Buchungen sind zunächst abgewählt. Aufgeteilte,
   verknüpfte und einmalige Buchungen, Anlagen, Umbuchungen und Gutschriften
   bleiben geschützt.
3. Entscheide, ob die Zuordnung auch für künftige Bank- und CSV-Importe gilt.
   Die Regel prüft Empfänger und Betrag centgenau sowie optional das Stichwort.
   Großschreibung und zusätzliche Leerzeichen spielen keine Rolle. Ein längeres
   Stichwort hat innerhalb desselben Betrags und Empfängers Vorrang. Bei
   Zahlungsdiensten ist ein Stichwort erforderlich. Regeln lassen sich unter
   **Kategorien & Regeln** wieder entfernen.
4. Bei sicheren Fixkosten kannst du einen Planposten ergänzen oder einen
   passenden bestehenden anpassen. Ab zwei Zahlungen in gleichen Abständen
   mit höchstens acht Tagen Unterschied im Buchungstag wird ein Rhythmus
   vorgeschlagen. Kontrolliere Fälligkeit und Bezugsmonat. Quartalsbeträge
   zählen im Monatsbudget anteilig, im Fälligkeitsmonat der Kontoprognose
   mit dem vollen Betrag. Ohne Auswahl eines Postens bleibt der Plan unverändert.
5. Unter **Vorschau** siehst du die betroffenen Buchungen und die Wirkung auf
   Regeln und Planung. Erst **Übernehmen** speichert. **Rückgängig** in der
   Buchungsliste gilt für den gesamten letzten Schritt bis zur nächsten
   Änderung, einem neu geladenen Datenstand oder dem Schließen der Seite.

Mögliche Doppelungen erscheinen oben in der Serienliste. Der Abgleich vergleicht
Namen oder Suchtexte, Beträge und Rhythmen laufender Pläne und Verträge.
Bereits durch Verträge ersetzte Posten zählen dabei nur einmal. Die Prüfung
löscht keine Einträge. Gleiche Beträge allein belegen keine Doppelung.

## Automatische Abrufe

Standardmäßig alle 12 Stunden, umstellbar auf 24 Stunden. Nur gebuchte EUR-Umsätze
werden übernommen. Spätere Abrufe überschneiden sich um 14 Tage. Die von der Bank
verfügbare Historie kann kürzer als der gewünschte Abrufzeitraum sein. Freigaben
laufen ab und müssen dann erneuert werden.

Nicht eindeutig abgleichbare Buchungen werden in einer Prüfliste zurückgehalten.
Manuelle Kategorien und Fixkostenentscheidungen bleiben beim Bankimport erhalten.

Für den Wechsel von der lokalen App unbedingt die Anleitung `MIGRATION.md` im
Repository verwenden. Persönliche Datenschutz-/Nutzungsseiten werden außerhalb
dieses Repositorys auf der eigenen Installation gepflegt.


## Ausgaben verstehen (ab 0.3.0)

### Monatsvergleich

Unter **Analyse → Warum war dieser Monat teuer?** Vormonat, Vorjahresmonat oder
den Durchschnitt der vorherigen zwölf Kalendermonate wählen. Ein Klick auf eine
Kategorie zeigt die Einzelbuchungen beider Zeiträume. Fehlende Monate gehen nicht
als Null in den Durchschnitt ein; die berücksichtigten Monate werden genannt.
Ein Monat mit importierten Buchungen ist kein Nachweis für vollständige Daten.
Bei einem laufenden oder am Ende unvollständig importierten Monat ist der
Vergleich bis zum gleichen Kalendertag voreingestellt.

### Aufteilen

Unter **Buchungen → Aufteilen** mindestens zwei positive Teilbeträge mit
Kategorie, Art und Fix-/Flexstatus eintragen. Die Summe muss centgenau dem
Kontoabgang entsprechen. Die ursprüngliche Buchung bleibt einmal erhalten.
Beispiel: 100 € Einkauf → 60 € Lebensmittel flexibel und 40 € Abo fix.

### Erstattungen

Den **positiven Geldeingang → Zuordnen → Erstattung** öffnen, die ursprüngliche
Abbuchung suchen und wählen. Bei aufgeteilten Käufen die Erstattung auf die
ursprünglichen Kategorien verteilen. Mehrere Teil-Erstattungen sind möglich,
insgesamt höchstens bis zum ursprünglichen Betrag pro Kategorie/Art/Status.
Eine Gutschrift kann genau einer ursprünglichen Abbuchung zugeordnet werden;
Sammelerstattungen für mehrere Abbuchungen werden noch nicht unterstützt.

In der Konsumansicht sinken die Kosten **im Monat des Geldeingangs**. Die ursprüngliche
Ausgabe wird nicht rückwirkend geändert. In der Kontoansicht bleibt die Erstattung
ein Geldeingang. Negative Nettokosten sind zulässig, etwa bei Rückzahlungen für
Käufe aus dem Vormonat. Kreisanteile beziehen sich auf positive Nettokategorien;
Erstattungsüberschüsse stehen separat. ETFs und Umbuchungen bleiben ausgeschlossen.

Über **Zuordnung → Zuordnung lösen** wird die Verbindung aufgehoben. Vor Änderungen
an der Aufteilung einer erstatteten Originalbuchung müssen deren Erstattungen
gelöst werden. Das verhindert widersprüchliche Beträge.

### Umbuchungen und Anlagen

Die Art **Umbuchung** oder **Anlage** kann direkt in der Buchung gewählt werden,
auch bei Eingängen. Beide werden in der Konsumansicht nicht als Einkommen gezählt.
Unter **Zuordnen** können zwei gleich hohe Gegenbuchungen verknüpft werden, sofern
beide vorhanden sind. Gleiche bekannte Konten sind ausgeschlossen. Bei unbekannten
Konten ist die tatsächliche Zugehörigkeit selbst zu prüfen. Vorschläge werden
niemals ohne Bestätigung angewendet. Für verbundene Zusatzkonten gibt es ab Version 0.23.0 eine automatische Erkennung über die Gegen-IBAN.

### Update von 0.2.0

Vor dem Update eine HA-App-Sicherung erstellen. Dieselbe Repository-App auf 0.3.0
aktualisieren und offene Dashboard-Seiten anschließend neu laden. Buchungen,
Kategorien, Einkommen und Bankfreigabe bleiben in `/data` erhalten. Kein erneuter
Import und keine Änderung der Rückleitungs-Integration erforderlich. Für eine
Rückkehr zu einer älteren Version auch deren Datensicherung wiederherstellen, da
sie die neue Erstattungslogik nicht kennt.

## Kontostandsprognose (ab 0.4.0)

Unter **Planung** einen Zeitraum von 30, 60 oder 90 Tagen oder von 6 oder 12 Monaten wählen. Die Kurve zeigt
Tagesendstände ab heute. Ein Tag ist über den Regler oder einen Kurvenpunkt
auswählbar; darunter stehen seine geplanten Ein- und Ausgänge.

### Kontostand als Ausgangspunkt

Ein gebuchter EUR-Saldo des verbundenen Haushaltskontos (ITBD oder CLBD) wird
übernommen. Verfügbare Salden mit Kreditrahmen/Vormerkungen werden nicht als
gebuchtes Guthaben verwendet. Liefert die Bank keinen geeigneten Saldo, unter
„Kontostand und Planung einstellen“ den Stand manuell hinterlegen. Er muss
alle bereits gebuchten Zahlungen des gewählten Stichtags enthalten. Danach
importierte Buchungen mit späterem Buchungsdatum werden hinzugerechnet;
Buchungen am Stichtag werden nicht nochmals gezählt.

Bei einem alten Saldo oder fehlendem Bank-Stichtag wird darauf hingewiesen.
Nicht importierte Umsätze und noch nicht gebuchte Kartenvormerkungen sind
unbekannt. Für eine aktuelle Prognose zuerst die Bankdaten aktualisieren.
Die Planung bezieht sich ausschließlich auf das verbundene Haushaltskonto;
Buchungen anderer ausdrücklich gekennzeichneter Konten sind ausgeschlossen.

### Was „Nach Terminzahlungen“ bedeutet

Verwendet wird der niedrigste geplante Kontostand vom Start bis zum Tag vor
dem nächsten eingeplanten regelmäßigen Eingang. Ohne solchen Eingang im
Prognosezeitraum gilt das Monatsende. Davon werden geschütztes Guthaben und
Sicherheitspuffer abgezogen. Negative Werte zeigen einen geplanten Fehlbetrag.
Die Kurve selbst zeigt den Kontostand nach terminierten Zahlungen, nicht dieses
bereinigte Guthaben. Flexible Monatswerte sind seit 0.8.0 separat ausgewiesen und
werden hier nicht abgezogen. Der Wert ist kein frei verfügbares Einkaufsbudget.

Geschütztes Guthaben ist Geld, das tatsächlich auf diesem Konto liegt und
im Prognosezeitraum liegen bleiben soll. Rücklagen auf anderen Konten und
Geld für hier bereits eingeplante Rechnungen nicht nochmals eintragen. Die
bestehende Rücklagenliste wird deshalb nicht pauschal vom Kontostand abgezogen.

### Fixkosten und Budgets

Fixkosten werden aus der bestehenden Liste übernommen. Bei Jahres-/Quartalskosten
muss dort der Fälligkeitsmonat festgelegt sein. Fehlt nur der Tag, wird er aus
vergangenen Buchungen geschätzt, ersatzweise auf das Monatsende gesetzt. Diese
Termine sind gekennzeichnet. Posten ohne planbaren Rhythmus/Fälligkeitsmonat
werden ausdrücklich als fehlend angezeigt.

Der Abgleich sucht passende Buchungsteile nach Betrag, Datum und Suchtext bzw.
eindeutiger Fixkostenkategorie. Eine Buchung kann nur einen Planposten erfüllen.
Mehrdeutige Treffer und deutliche Betragsabweichungen bleiben offen. Erkannte
Zahlungen stehen als „Bereits gebucht“ in der Liste und werden nicht erneut
als zukünftiger Kontoabgang eingerechnet. Offene Ausgaben mit vergangenem
Fälligkeitstag bleiben vorsichtshalber ab heute eingeplant.

Seit **0.8.0** gibt es keine erfundenen Tagesbuchungen aus Monatsbudgets oder
Durchschnittswerten mehr. Kurve, Tagesdetails, Endstand und niedrigster geplanter
Stand berücksichtigen nur die Zahlungen mit Termin. Tatsächliche Einkäufe werden
wie bisher über den gebuchten Kontostand bzw. später importierte Buchungen erfasst.

### Separate Monatsbudgets und flexible Ausgaben (ab 0.8.0)

Unter dem Verlauf zeigt **Flexible Ausgaben im Blick** Karten nach dem Prinzip
Monatswert, Verbrauch und Rest. Der Monat ist für den aktuellen Prognosezeitraum
wählbar. Suchfeld und Reiter **Budgets / Buchungen** helfen bei vielen Kategorien.

- **Dein Budget:** gespeichertes monatliches Limit für die gesamte Kategorie.
  Bereits gebuchte Konsumausgaben und offene terminierte Ausgaben dieser Kategorie
  werden abgezogen. Fixkosten innerhalb des Limits zählen dadurch einmal.
- **Automatischer Ø:** typischer flexibler Monatswert aus bis zu sechs abgeschlossenen
  Vergleichsmonaten. Fixkosten und Verträge sind ausgenommen; der gebuchte flexible
  Verbrauch wird abgezogen. Zusätzliche geplante Sonderzahlungen stehen in der Kurve.
- **Ohne Planwert:** zu wenig Vergleichsdaten oder keine regelmäßig wiederkehrenden
  Ausgaben. Der zukünftige Rest bleibt unbekannt und wird nicht als 0 € geschätzt.

Die Anzeige **Noch vorgesehen** summiert bekannte positive Restbeträge einmal pro
Monat. Kategorien ohne Planwert werden genannt. Ein überschrittener Monatswert
wird rot gezeigt, mit 0 € verbleibendem Planrahmen; es entstehen keine negativen
künftigen Zahlungen. Erstattungsüberschüsse erzeugen keinen zusätzlichen erwarteten
Verbrauch über den Monatswert hinaus. Anlagen und eigene Umbuchungen gehören
nicht in diese flexible Konsumübersicht.

Eine Karte öffnet das Monatsdiagramm mit aktueller Budget-/Ø-Linie, eine Tabelle
der Vergleichswerte sowie die zugehörigen Buchungen. Diagrammbalken oder die
Monatsauswahl filtern die Buchungsliste. Ein Klick auf eine Buchung öffnet deren
vollständigen Zweck und Vertragszuordnung. Historische Balken zeigen die tatsächlich
erfassten Ausgaben; die Linie bezeichnet den aktuell gewählten Monatswert und ist
kein historisch versioniertes Budget.

In den Details können eigene Budgets angelegt, geändert und entfernt werden.
Die Monatsauswahl beschränkt eine Budgetänderung nicht auf den angezeigten Monat.
Bei aktivem Übertrag bleiben die früheren Grundbeträge für dessen Berechnung erhalten. Nach Entfernen des Limits
erscheint wieder ein automatischer Ø, sofern ausreichende Vergleichsdaten bestehen.
Die Buchungen bleiben erhalten. Die Prognoseoption **Eigene Kategoriebudgets in der
Monatsübersicht verwenden** betrifft diese Monatswerte, nicht die Kurve.

### Monatlich unterschiedliches Einkommen

Einen Einkommensplan nur anlegen, wenn das Geld auf dieses Konto fließt. Für
jede Person kann der Betrag aus ihren gespeicherten Monatsnettos stammen.
Unter „Monatsnetto für kommende Monate“ lassen sich diese Werte bearbeiten.
Eine leere Zelle bedeutet unbekannt, 0 € bedeutet ausdrücklich kein Einkommen.
Die Werte werden gemeinsam mit der bestehenden Fixkostenaufteilung gespeichert.

Fehlt ein Monatsnetto, wird der Standardbetrag als Schätzung angeboten und
nur mit aktivierter Option „Geschätztes Einkommen … einbeziehen“ gerechnet.
Ein regelmäßiger Eingang ohne solche Monatsbindung verwendet den festen
Planbetrag. Bereits gebuchte Eingänge werden anhand des Zahlungsbeteiligten
und Betrags erkannt. Überfällige, noch nicht eingegangene Einnahmen werden
nicht als künftiges Guthaben gerechnet.

### Einmalposten und Korrekturen

Einmalige Beträge mit Vorzeichen, Datum und Kategorie eintragen. Ein Suchtext
erlaubt den späteren Abgleich mit dem tatsächlichen Umsatz. Ohne Suchtext
muss der Posten nach Zahlung über „Nicht mehr erwarten“ aus der Prognose
genommen werden. Diese Entscheidung lässt sich umkehren. Es entstehen keine
echten Buchungen durch das Planen. Änderungen an Einkommens- und Einmalplänen
sind durch Entfernen und erneutes Anlegen möglich.

### Update von 0.3.0

HA-App-Sicherung erstellen, dieselbe Repository-App auf 0.4.0 aktualisieren und
geöffnete Dashboard-Seiten neu laden. Die Bankverbindung und vorhandenen Daten
bleiben erhalten. Für dieses Update keine neue Rückleitungs-Integration installieren.

## Automatische Erkennung (ab 0.5.0)

Die Prognose lernt standardmäßig aus den vorhandenen lokalen Buchungen und
aktualisiert ihre Schätzungen nach jedem Import. Die Rohbuchungen, gespeicherten
Fixkosten und manuellen Budgets werden dabei nicht umgeschrieben. Unter
**Planung → Automatisch erkannt** stehen erkannte Muster, Quellen, Monatswerte
und eine qualitative Erkennungsstufe (mittel/hoch). Diese Stufe ist keine
statistische Garantie. Die Erkennung kann in den Planungseinstellungen abgeschaltet
werden. Einzelne Muster lassen sich ausschließen und später wieder zulassen.

### Rhythmen und Fälligkeit

Ähnliche Abbuchungen desselben Zahlungspartners und derselben Kategorie werden
nach Betrag und gegebenenfalls Mandatsreferenz getrennt. Regelmäßige Monatsabstände
und ähnliche Zahlungstage ergeben einen geschätzten Rhythmus (1, 2, 3, 6 oder
12 Monate). Für vorhandene bekannte Rhythmen können zwei Zahlungstermine genügen,
sonst sind mindestens drei nötig. Wiederholte Zahlungen im gleichen Monat sind
kein eindeutiger Vertragsrhythmus. Eigene Fälligkeitstage und Monate bleiben
vorrangig. Ein vorhandener normalisierter Monatsbetrag wird ebenfalls beibehalten.

Neue Fixkostenmuster werden nur bei passenden Vertragskategorien oder bereits
als sichere Fixkosten eingeordneten Buchungen verwendet. Ein Supermarkt wird
deshalb nicht allein durch wiederholte Einkäufe zum Vertrag. Lange ausgebliebene
Serien werden nicht unbegrenzt fortgeschrieben. Ausreichende Historie bleibt
notwendig: Zwei jährliche Buchungen reichen für einen unbekannten Jahresvertrag
noch nicht aus.

### Gehalt

Mindestens drei beobachtete Gehaltsmonate desselben Zahlungspartners liefern den
typischen Termin. Monatsendzahlungen werden am letzten Wochentag des Monats
angesetzt; Feiertage sind nicht berücksichtigt. Der Betrag ist der Median der
letzten drei beobachteten Monatszahlungen. Damit beeinflusst eine einzelne
Sonderzahlung die Prognose weniger. Bereits gebuchtes Gehalt wird nicht erneut
eingeplant, auch wenn sein Betrag vom Schätzwert abweicht.

Ein vorhandener manueller Einkommensplan für denselben Zahlungspartner hat Vorrang.
Automatisch gelernt wird nur aus tatsächlichen Kontoeingängen; ein manuell
eingetragenes Netto der zweiten Person erzeugt weiterhin keinen automatischen
Kontoeingang. Explizite Einkommenspläne können wie bisher auf Monatsnettos zugreifen.
Die Option für fehlende manuelle Monatsnettos ist getrennt von der automatischen
Gehaltserkennung.

### Flexible Ausgaben

Fehlt ein eigenes Kategorienbudget, können typische variable Ausgaben geschätzt
werden. Grundlage sind bis zu sechs vergangene Kalendermonate mit Buchungen.
Der erste Importmonat und der laufende Monat werden vorsichtshalber ausgelassen;
Monate ganz ohne Buchungsdaten werden nicht als Null gezählt. Mindestens zwei
Vergleichsmonate und wiederholte Ausgaben in mindestens der Hälfte der Monate
sind erforderlich. Importvollständigkeit lässt sich daraus nicht sicher beweisen.

Für Lebensmittel, Tanken und Drogerie werden die passenden flexiblen Abbuchungen
betrachtet. In anderen Kategorien zählen nur Händler mit Ausgaben in mindestens
zwei Vergleichsmonaten. Seltene Reparaturen, Reisen oder Einzelkäufe gehen dadurch
nicht pauschal in einen monatlichen Durchschnitt ein. Große Monatswerte werden
oberhalb von Median plus dem Maximum aus dreifacher Medianabweichung, halbem
Median und 20 € begrenzt. Der daraus berechnete Durchschnitt und die ursprünglichen
Monatswerte sind sichtbar. Dies ist ein Planwert und kein Ausgabenlimit.

Der automatische flexible Monatswert steht seit 0.8.0 separat in den Budgetkarten.
Er wird nicht auf Tage verteilt und verändert die Kontostandskurve nicht.
Ein eigenes Kategoriebudget hat Vorrang und umfasst die gesamte Kategorie.
Zugeordnete Erstattungen senken auch die historischen flexiblen Vergleichswerte.

Unter **Buchungen → Als einmalig markieren** können Sonderkäufe oder Sonderzahlungen
vom Lernen ausgeschlossen werden. Sie bleiben vollständig in den tatsächlichen
Monatsauswertungen und im Kontosaldo enthalten. Keine automatische Methode kann
alle Einmalereignisse oder Vertragsenden zuverlässig erkennen; die Quellen und
Korrekturmöglichkeiten sind deshalb Bestandteil der Ansicht.

## Eigenes Monatsbudget und Kostenbeteiligung (ab 0.9.0)

Das verbundene Konto und das Hauptbudget gehören der **ersten Person**:

**Eigenes Netto + eingegangene Kostenbeteiligungen + weitere tatsächliche Einnahmen
− gemeinsame Verpflichtungen − eigene persönliche Verpflichtungen = Monatsbudget.**

Das Netto der zweiten Person dient ausschließlich dazu, ihren proportionalen Anteil
an den gemeinsamen Kosten zu bestimmen. Es wird nicht zum eigenen Einkommen addiert.
Auch der berechnete Soll-Anteil ist kein bereits erhaltenes Geld. Ein entsprechender
Unterschied zwischen Soll und tatsächlich eingegangener Beteiligung wird separat
angezeigt. Ein fehlender zweiter Nettowert blockiert das eigene Budget nicht; nur die
Kostenaufteilung bleibt offen. Vorhandene Einkommenspläne aus dem zweiten Monatsnetto
werden nicht mehr als Eingang auf dem Konto der ersten Person geplant.

Unter **Buchungen → Zweck ansehen** einen tatsächlichen Eingang als **Kostenbeteiligung
von Person 2** markieren und **Eingang zuordnen** wählen. Alternativ in der Buchungsart
**Kostenbeteiligung** auswählen. So zählt auch ein zuvor als Haushaltsgeld/Umbuchung
kategorisierter Eingang zum eigenen Budget. Die originale Kontobuchung bleibt einmal
vorhanden; der Bankkontostand wird durch die Zuordnung nicht zusätzlich erhöht.

Optional können unzugeordnete Eingänge desselben vollständigen Absenders erkannt
werden, auch bereits vorhandene. Diese private Regel berücksichtigt Groß-/Kleinschreibung
und überzählige Leerzeichen, aber keine Teilnamen. Sie wird auch beim CSV-/Bankimport
angewendet. Eine ausdrücklich ausgenommene Buchung wird nicht wieder zugeordnet.
Ohne bestätigte Zuordnung können wir die Identität eines Absenders nicht zuverlässig
allein aus einem kurzen Anzeigenamen ableiten.

Teilzahlungen werden addiert. Fehlende Zahlungen bleiben offen; Mehrzahlungen werden
als solche ausgewiesen. Erstattungen und verknüpfte eigene Umbuchungen sind keine
Kostenbeteiligung. Nicht als Gehalt eingeordnete normale Einnahmen erscheinen als
weitere Eingänge; bereits berücksichtigtes eigenes Gehalt wird nicht nochmals addiert.

Flexible Schätzungen und Kategoriebudgets verändern den Ausgangswert nicht. Quartals-
und Jahreszahlungen zählen mit dem Monatsanteil. **Davon noch übrig** zieht bereits
importierte flexible Ausgaben und Anlagen ab. Private Pläne der zweiten Person dienen
ihrer eigenen Aufteilung und erzeugen keine erwarteten Kontoabgänge auf diesem Konto.
Wurde eine ihrer Verpflichtungen tatsächlich über das verbundene Konto bezahlt, wird
sie im eigenen Budget als gebuchter Betrag berücksichtigt.

### Gemeinsam oder persönlich

Bei jedem Fixkostenposten und Vertrag **Wer trägt diese Kosten?** auswählen:

- **Gemeinsam:** Aufteilung nach den monatlichen Nettoeinkommen.
- **Nur Person 1 / Nur Person 2:** Vollständig dem persönlichen Budget zuordnen.

Die Namen entsprechen den eingerichteten Anzeigenamen. Bestehende Posten ohne
Zuordnung gelten weiterhin als gemeinsam. Persönliche Verträge deshalb einmalig
bearbeiten. **Auch in der Fixkostenliste anzeigen** steuert bei Verträgen nur die
Darstellung. Ein ausgeblendeter gemeinsamer oder eigener Vertrag bleibt im eigenen Budget und
in der Kontostandsprognose enthalten. Private Pläne der zweiten Person bleiben
auf deren Aufteilung beschränkt. Verknüpfte Fixkostenposten werden durch ihren Vertrag ersetzt und nicht
doppelt gezählt; die Kostenzuordnung des Vertrags gilt.

### Einkommen pro Monat

Die eingetragenen Monatsnettos haben Vorrang, auch ein ausdrücklich eingetragener
Wert von 0 €. Ohne Eintrag wird auf passende aktuelle Gehaltsbuchungen und danach
auf Einkommenspläne zurückgegriffen. Gehaltsbuchungen ohne personenspezifischen
Plan werden wie bisher der ersten Person zugerechnet. Für Gehalt der zweiten
Person auf demselben Konto einen passenden Einkommensplan verwenden oder ihr
Monatsnetto ausdrücklich eintragen. Ein Planbetrag ohne Buchung ist eine Schätzung.
Fehlendes Einkommen bleibt unbekannt. Die proportionalen Anteile benötigen beide
Nettoeinkommen; das eigene Budget benötigt das erste Netto und tatsächliche Eingänge. Die Beträge lassen sich direkt in
den persönlichen Budgetkarten ändern und gelten nur für diesen Monat.

Die Kontostandsprognose darunter verwendet weiterhin echte Bankeingänge,
Fälligkeiten und Einmalposten. Flexible Schätzungen und Budgets stehen separat
in der Monatsübersicht. Ein eingetragenes
Monatsnetto erzeugt keinen zusätzlichen Bankeingang. Das Monatsbudget ist keine
Aussage über das heute auf dem Konto verfügbare Guthaben.

## Vertragsverwaltung (ab 0.6.0)

Unter **Verträge** können vorhandene Fixkosten oder erkannte Zahlungen als
Vorlage übernommen werden. Beim Speichern Anbieter, Suchtext, Betrag pro
Zahlung und Termine prüfen. Ein neuer Vertrag kann auch manuell angelegt werden.

Ein verknüpfter Fixkostenposten bleibt gespeichert, wird aber in der Prognose
und in den aktuellen Fixkostensummen/Anteilen durch den Vertrag ersetzt. So
werden keine doppelten Kosten eingeplant. Mehrere gleichzeitig laufende Verträge
dürfen nicht denselben Posten ersetzen. Erkannte automatische Vertragsmuster
werden ebenfalls zugunsten des verwalteten Vertrags zurückgestellt.

### Preise und Buchungszuordnung

Abbuchungen werden über Suchtext und Kategorie zugeordnet. Bei mehreren passenden
Verträgen dient der nächste gespeicherte Betrag zur Unterscheidung; Gleichstände
bleiben ungeklärt. Bei mehreren Policen desselben Anbieters am besten eine genaue
Mandatsreferenz als Suchtext verwenden. Als einmalig markierte Buchungen werden
für den Preisverlauf nicht verwendet. Eine abweichende Abbuchung ist ein Hinweis,
kein Beweis für eine vertragliche Preiserhöhung.

Die Standardeinstellung verwendet den letzten passenden Zahlbetrag für die
Prognose. Alternativ bleibt ein eigener Planbetrag maßgeblich. Der gespeicherte
Betrag wird erst mit „Letzten Betrag als Planbetrag übernehmen“ geändert. Der
Preisverlauf aus den Buchungen bleibt sichtbar.

### Laufzeiten und Fristen

Vertragsbeginn, Laufzeitende und Kündigungsfrist laut eigenen Unterlagen
eintragen. Die Frist kann in Kalendertagen oder Kalendermonaten berechnet oder
als exaktes Datum hinterlegt werden. Das genaue Datum hat Vorrang. Es werden
keine gesetzlichen Kündigungsfristen angenommen. Bei besonderen Vertragsregeln
das bestätigte exakte Datum verwenden. Ohne ausreichende Angaben bleibt die
Frist unbekannt.

Eine Verlängerung wird nur angenommen, wenn eine Monatszahl größer null
eingetragen ist. Nach Ablauf wird das Ende anhand dieser Angabe weitergerechnet.
Ein exaktes Datum aus einer alten Laufzeit wird dabei nicht als neue Frist
weiterverwendet. Anstehende Fristen bis 30 Tage sowie verstrichene Fristen sind
im Vertragsbereich sichtbar; die Übersicht weist zusätzlich auf sie hin.

„Gekündigt bis Enddatum“ benötigt ein bestätigtes Enddatum. Bis dahin werden
fällige Zahlungen weiter geplant; danach stoppt die Prognose. „Beendet /
archiviert“ stoppt die Planung unmittelbar, ohne Vertragsdaten und Buchungen
zu löschen. Die Beträge pro Jahr sind normalisierte Hochrechnungen, keine
Restlaufzeitabrechnung.

### Kalender

„Frist als Kalendertermin“ lädt eine ICS-Datei herunter. Sie kann in einen eigenen
Kalender importiert werden und enthält eine Erinnerung sieben Tage vor der Frist.
Die Unterstützung der Erinnerung hängt vom Kalenderprogramm ab. Die Datei wird
nicht automatisch mit späteren Vertragsänderungen synchronisiert. Die Anwendung
versendet keine Kündigungen, E-Mails oder Push-Nachrichten.

### Update

Dieselbe Repository-App auf 0.6.0 aktualisieren und geöffnete Seiten neu laden.
Bestehende Daten, Bankverbindung und Rückleitungs-Integration bleiben erhalten.
Verträge werden in der gemeinsamen JSON-Sicherung mitgesichert.

## Buchungen unter Fixkosten (ab 0.26.0)

Am Smartphone unter **Mehr → Fixkosten & Rücklagen**, am Desktop unter **Fixkosten** öffnen.
**Alle Buchungen** zeigt die Abbuchungen aller Monate. **Buchungen** neben einem Posten
öffnet dessen Verlauf. Über die Suche und den Monatsfilter lassen sich Treffer eingrenzen.
Anzahl und Summe beziehen sich auf alle Treffer, auch wenn erst die ersten 40 angezeigt werden.
Bei aufgeteilten Buchungen zählen nur die passenden Teilbeträge. Erstattungen werden nicht
von den angezeigten Abbuchungen abgezogen.

Die Liste unterscheidet direkte Verknüpfungen, automatische Zuordnungen, Vertragsabgleich
und Monatsabgleich. Unter **Ohne Zuordnung** stehen auch als Fixkosten markierte oder zur
Prüfung vorgemerkte Abbuchungen ohne Treffer. Verträge, deren Anzeige unter Fixkosten
abgeschaltet ist, bleiben in der Vertragsverwaltung einsehbar.

**Mögliche Doppelplanung** weist auf ähnlich angelegte Posten und Verträge hin.
Über **Buchungen vergleichen** lässt sich überprüfen, ob beide dieselbe Zahlung anzeigen
oder verschiedene Abbuchungen enthalten. Auch ohne Hinweis kannst du einen Posten öffnen
und **Mit Vertrag vergleichen** wählen. In der gemeinsamen Summe zählt derselbe
Buchungsteil nur einmal. Getrennte Kontobuchungen bleiben auch bei gleichem Datum und
Betrag getrennt. Über **Buchungsdetails** kannst du den Verwendungszweck prüfen und
die Zuordnung ändern.

Der Vergleich allein ändert keine Daten. Falls beide Einträge dieselbe Verpflichtung
beschreiben, kannst du über **Vertrag prüfen** das Feld **Vorhandenen Fixkostenposten
ersetzen** aufrufen. Erst mit dem Speichern des Vertrags ersetzt er den gewählten Posten
in der Planung und übernimmt dessen direkte Buchungszuordnungen.

## Zuordnungen prüfen (ab 0.25.0)

**Einzelne Abbuchung** · Unter **Buchungen** die Zeile aufklappen und **Zweck ansehen** wählen.
Im Feld **Vertrag oder Fixkostenposten** das Ziel wählen und **Zuordnung speichern**.
Die Buchung übernimmt die Kategorie des Ziels und den Fixkostenstatus „Sicher“.
„Keine direkte Zuordnung“ löst die Verknüpfung und lässt Kategorie und Fixkostenstatus bestehen.

**Mehrere Monate korrigieren** · Unter **Buchungen → Zuordnungen prüfen** Empfänger und Ziel wählen.
Die Liste zeigt die geeigneten Ausgaben für dieses Konto über alle Monate, unabhängig vom Monatsfilter.
Über **Passende Vorschläge auswählen** lassen sich eindeutige Treffer vormerken. Bereits manuell
zugeordnete, bearbeitete oder geprüfte Buchungen bei Bedarf einzeln anhaken.
Unter **Vorschau** das alte und neue Ziel vergleichen, dann **Zuordnen** drücken.
**Rückgängig** ist bis zur nächsten Änderung oder zum Neuladen verfügbar.
Aufteilungen, Erstattungen, Umbuchungen und einmalige Zahlungen sind von der Sammelkorrektur ausgenommen.

**Neue Abbuchungen** · Für verschiedene Leistungen desselben Empfängers getrennte Posten mit
eindeutigen Namen anlegen. Den Empfänger oder einen präzisen Text als Suchbegriff, den Rhythmus
und bei mehrmonatigen Posten einen Fälligkeitsmonat hinterlegen. Bei Verträgen den Betrag je
Zahlung angeben, bei Fixkosten den Monatsanteil. Eine eindeutige Mandatsreferenz aus einer
manuellen Zuordnung oder ein passender Verwendungszweck kann auch bei geänderten Beträgen
einen Treffer liefern. Für annähernde Beträge gilt eine Toleranz von acht Prozent im passenden
Monat. Bei konkurrierenden Treffern erscheint „Zuordnung prüfen“. Eine direkte Zuordnung hat
Vorrang. Der Vertragsmodus „Nur einzeln zugeordnete Buchungen“ bleibt erhalten.
Für die Unterscheidung von Kindergarten und Grundsteuer helfen diese Begriffe im Postennamen.
Als Essensgeld erkennbare Zahlungen bleiben bei diesem Abgleich außen vor.

## PayPal und direkte Vertragszuordnung (ab 0.6.1)

Unter **Buchungen → Zweck ansehen** wird der vollständige übermittelte
Verwendungszweck angezeigt. Bei üblichen PayPal-Referenzpräfixen zeigt die Tabelle
den danach stehenden Händlertext zuerst. Die Rohdaten werden dafür nicht
verändert. Fehlt der Händlername in den von der Bank gelieferten Daten, lässt
er sich aus einer PayPal-Zahlungsnummer nicht zuverlässig rekonstruieren.

Über **Zweck ansehen** kann eine einzelne Abbuchung direkt einem vorhandenen
Vertrag zugeordnet oder als Vorlage für einen neuen Vertrag verwendet werden.
Die Verknüpfung hat für die Buchungszuordnung Vorrang vor Kategorie und Suchtext.
Andere PayPal-Zahlungen werden dadurch nicht automatisch verknüpft.

Bei einem stabilen Händlertext kann der Vertrag weiterhin automatisch über einen
präzisen Suchtext zugeordnet werden. Allgemeine Suchtexte wie „PayPal“ reichen
dafür nicht aus. Im Modus **Nur einzeln zugeordnete Buchungen** werden nur explizit
verknüpfte Zahlungen verwendet. Bei reinen PayPal-Zahlungsreferenzen ist dieser
Modus in neuen Vertragsvorlagen voreingestellt.

Eine direkte Gesamtzuordnung ist für einzelne Abbuchungen vorgesehen. Bei
aufgeteilten Buchungen oder verknüpften Umbuchungen ist sie nicht verfügbar. Vor
einer nachträglichen Aufteilung einer verknüpften Abbuchung zuerst den Vertragslink
lösen. Die Kategorie kann unabhängig bearbeitet werden. Import und Dublettenabgleich
behalten den Link und den unveränderten Originalzweck bei.


## Darstellung (ab 0.10.0)

Oben bei **Darstellung** zwischen **Automatisch**, **Hell** und **Dunkel** wählen.
Die Auswahl gilt für Dashboard und Bankverbindung und wird nur in diesem Browser
gespeichert. Handy und Desktop können unterschiedliche Einstellungen verwenden.

**Automatisch** übernimmt das eindeutige CSS-Farbschema eines erreichbaren
Home-Assistant-Rahmens. Ist dieses nicht erkennbar (zum Beispiel beim direkten
Öffnen oder bei einem anderen Ursprung), gilt die Hell-/Dunkel-Einstellung des Geräts.
Änderungen werden während der Nutzung übernommen. Eine manuelle Auswahl hat Vorrang.
Bei blockiertem Browserspeicher bleibt die Auswahl bis zum nächsten Laden aktiv.

Die Darstellung verändert keine Kontostände, Buchungen, Budgets oder gemeinsamen
Einstellungen und ist nicht Bestandteil der Finanzdatensicherung.


## Startseite und Navigation ab 0.11.0

**Heute** zeigt den laufenden Monat in der Zeitzone Europe/Berlin. Bei einem
Bankimport steht der Zeitpunkt des letzten Imports neben dem Monat. Der
Kontostand kann einen anderen Stichtag haben. Sein Ausgangsdatum und seine
Quelle stehen deshalb in der Karte „Konto & Termine“.

**Vom Monatsbudget übrig** entspricht dem Restbetrag unter „Planung“.
Vom eigenen Netto und weiteren berücksichtigten Eingängen gehen die
monatlichen Verpflichtungen, die bereits gebuchten flexiblen Ausgaben und
Anlagen ab. Noch offene Kostenbeteiligungen erhöhen das Budget erst beim
Eingang. Künftige Einkäufe sind noch nicht berücksichtigt. Die Prognose nach
Terminzahlungen berücksichtigt dagegen auch geschütztes Guthaben und Puffer.
Ein Tipp auf einen Termin öffnet bei vorhandenem Kontostand den betreffenden
Tag in der Planung. Ohne Kontostand öffnet sich die Zahlungsliste.

**Im Blick behalten** führt zu den offenen Hinweisen. Die Glocke im
Seitenkopf öffnet die vollständige Liste. Die Budgetbalken berücksichtigen auch eingeplante Terminzahlungen.
„Sonstiges“ und Prüffälle umfassen alle Monate. Über „Analyse“ sind die
einzelnen Monate und Vergleiche erreichbar.

**Gesamtauswertung & Einkommen** unterhalb der letzten Buchungen enthält
weiterhin die bisherige Gesamtansicht und die Eingabefelder für beide
Nettoeinkommen. Auf kleinen Bildschirmen ist dieser Abschnitt beim Start
eingeklappt. Über **Mehr** erreichst du Bankverbindung, CSV-Import und
Sicherungen sowie auf dem Smartphone Fixkosten und Verträge.

## Hinweiszentrale und Buchungen ab 0.12.0

Die Glocke ist in jeder Dashboard-Ansicht oben erreichbar. Ihre Zahl zählt
Hinweise. Mehrere Buchungen mit demselben Prüfbedarf bilden einen gemeinsamen
Hinweis mit eigener Stückzahl. „Heute“ zeigt die ersten drei Hinweise.
In der Hinweiszentrale lässt sich die Liste nach Bereich filtern. Ein Tipp
öffnet die passende Ansicht, z. B. die gefilterte Buchungsliste oder den Vertrag.

- **Dringend** umfasst unter anderem Fehlbeträge, ein überschrittenes
  Monatsbudget, fehlgeschlagene Bankabrufe, abgelaufene Bankfreigaben und
  verstrichene oder innerhalb von sieben Tagen fällige Kündigungsfristen.
- **Zu prüfen** enthält einzelne überschrittene Kategoriebudgets,
  ausstehende Beteiligungen, Prüffälle, mögliche Importdubletten und
  fehlendes Monatsnetto. Vertragsfristen erscheinen bis zu 30 Tage vorher,
  eine ablaufende Bankfreigabe sieben Tage vorher.
- **Im Blick** zeigt für aktivierte Kategoriebudgets ab 80 Prozent den
  verbleibenden Betrag. Bereits eingeplante Terminzahlungen zählen mit.
  Hier erscheint auch ein fehlender oder mehr als drei Tage alter Kontostand.

Die Hinweise werden beim Laden und bei der Aktualisierung der Daten neu
berechnet. Sie lösen keine externen Nachrichten oder Zahlungen aus.
Die Bankseite bleibt der Ort für die Prüfung von Dubletten und die erneute
Bankfreigabe. Die bisherigen Benutzerrechte gelten weiter.

### Buchungen bearbeiten

Die Suche berücksichtigt Namen, Verwendungszweck, Notizen, Kategorien und
Beträge. „17,35“ findet beide Zahlungsrichtungen, „-17,35“ gezielt Ausgaben.
„Größter Betrag“ sortiert nach dem Betrag ohne Vorzeichen. Der Saldo bezieht
sich auf alle passenden vollständigen Buchungen über alle Ergebnisseiten,
auch wenn eine Kategorie nur einem Teilbetrag zugewiesen ist.

„Prüffälle“ und „Sonstiges“ lassen sich kombinieren. Auf dem Smartphone
öffnet „Filter“ die Monats-, Richtungs- und Kategorieauswahl sowie die
Sortierung. „Details“ öffnet weitere Aktionen der Buchung. Die Darstellung
für das Dashboard ist auf dem Smartphone unter „Mehr“ erreichbar.

Seit Version 0.21.1 öffnet ein Tipp auf **Kategorie**, **Art** oder
**Fixkosten** in einer Buchung eine Auswahl im Dashboard. Die aktuelle
Auswahl trägt ein Häkchen. Bei Kategorien kannst du einen Teil des Namens
eingeben und die Treffer anhand der Symbole erkennen. Mit dem × schließt du
die Liste ohne Änderung.

Die Auswahl wird sofort gespeichert. Die Karte bleibt offen, sodass du
weitere Felder ändern und bei einem Prüffall **Geprüft** antippen kannst.
Passt die geänderte Buchung nicht mehr zum Filter, bleibt sie bis zum
Schließen oder Bestätigen mit einem Hinweis sichtbar. Anzahl und Saldo
beziehen sich weiterhin nur auf die passenden Treffer.

- Bei passenden Einträgen unter „Sonstiges“ übernimmt ein Tipp auf den
  Vorschlag die Kategorie. „Vorschläge prüfen“ zeigt die bereits bekannte
  Sammelvorschau über alle Monate, unabhängig von den aktuellen Filtern.
- Über „Mehrere auswählen“ lassen sich bis zu 25 Buchungen der aktuellen
  Seite gemeinsam kategorisieren. Die Auswahl endet bei einem Wechsel der
  Ergebnisseite oder der Filter. Bei Aufteilungen, Vertragsverknüpfungen,
  zugeordneten Erstattungen und gepaarten Umbuchungen ist die Sammeländerung
  gesperrt. Die ursprünglichen Buchungsbeträge bleiben erhalten.
- „Rückgängig“ stellt die letzte Änderung an Kategorie, Buchungsart,
  Fixkostenstatus, Einmal-Markierung oder Prüfstatus wieder her. Auch eine
  Sammelzuordnung kann als ein Schritt zurückgenommen werden. Das funktioniert
  im geöffneten Tab auch nach dem automatischen Speichern. Nach einer weiteren
  Änderung, einem neu geladenen Datenstand oder einem Speicherkonflikt verfällt
  die vorherige Möglichkeit. Für Importe, Aufteilungen und Verknüpfungen
  gelten weiterhin die jeweiligen eigenen Korrekturwege.

## Budgets ab 0.20.0

Öffne **Budgets** direkt neben **Heute**. Auf dem Handy steht der Menüpunkt
in der unteren Leiste. Die Ansicht zeigt zuerst den aktuellen Monat. Du kannst
die letzten zwölf Monate sowie jeden älteren Monat mit vorhandenen Buchungen
auswählen. Die Schaltfläche **Heute** springt zurück zum aktuellen Monat.

### Monatsstand

Die Übersicht zeigt alle Kategorien, auch eigene Kategorien, Fixkosten und
Positionen ohne Budget. Suche etwa nach „Lebensmittel“ oder „Tanken“.
Die Filter **Mit Budget**, **Ohne Budget** und **Über Budget** grenzen die
Liste ein. Die Summen oben beziehen sich immer auf den gesamten Monat.

- **Ist mit Limit** zählt nur die tatsächlichen Konsumausgaben der Kategorien
  mit Budget. Teilbuchungen zählen anteilig. Zugeordnete Erstattungen reduzieren
  den Verbrauch im Monat des Geldeingangs.
- **Restbudget** ist die Summe der Monatslimits inklusive verfügbarer Überträge
  abzüglich dieser Ausgaben. Eine einzelne Kategorie kann trotz positivem
  Gesamtbetrag über ihrem Limit liegen. Der Betrag ist dann rot markiert.
- Der **Gesamtkonsum** enthält zusätzlich Ausgaben ohne Limit. Geldanlagen,
  Umbuchungen und Einnahmen stehen in eigenen Gruppen. Bei Geldanlagen und
  Umbuchungen werden Eingänge von Abgängen abgezogen.
- Ausstehende Zahlungen verändern den Ist-Wert erst nach der Buchung.
  Unter **Planung** werden sie bei der Vorschau bereits berücksichtigt.

### Verlauf und Buchungen

Wähle **Verlauf** und den Zeitraum von **3, 6 oder 12 Monaten**. Der gewählte
Monat steht zuerst. Auf dem Handy kannst du die Tabelle seitlich verschieben.
Tippe auf einen Betrag oder im Monatsstand auf die Kategorie, um die Buchungen
anzusehen. In den Details kannst du den Monat wechseln und über die einzelne
Buchung deren Bearbeitung öffnen.

### Monatsbalken ab 0.21.0

Unter **Budgets → Monatsstand** siehst du die Balken für den Gesamtkonsum
und für jede Kategorie. Standardmäßig erscheinen sechs Monate. Links steht
der älteste Monat, rechts der gewählte Monat. Tippe auf die Kategorie, um das
Diagramm zu vergrößern. Ein Tipp auf einen Balken zeigt den genauen Betrag
und die Buchungen des Monats. Die Vergleichslinie bleibt dabei an derselben
Stelle. Um den gesamten Zeitraum zu verschieben, wechsle den Monat oben
in der Übersicht.

Die gestrichelte Linie zeigt den Durchschnitt der sichtbaren **Vormonate**.
Bei sechs Monaten sind das bis zu fünf Vormonate. Monate ohne Buchungsdaten
erscheinen als Strich und bleiben aus der Rechnung heraus. Gibt es Buchungen,
aber keine in einer bestimmten Kategorie, zählt diese Kategorie mit 0 €.
Ohne Vormonatsdaten bleibt der Vergleich offen.

Türkis bedeutet unter dem Durchschnitt, Orange darüber und Blau genau im
Durchschnitt. Der Betrag neben den Balken zeigt die Differenz in Euro.
Die Einhaltung des Budgets wird separat ausgewiesen. Du kannst beispielsweise
über dem Durchschnitt liegen und noch Budget übrig haben.

Der rechte Balken des laufenden Monats zeigt nur die bisherigen Buchungen.
Für den Gesamtkonsum und in den Kategoriedetails gibt es zusätzlich einen
Vergleich bis zum letzten erfassten Buchungstag. Ist das etwa der 12., zählen
dafür in den Vormonaten nur Buchungen vom 1. bis zum 12.

### Budget bearbeiten

Über **Monatslimit festlegen** oder **Monatslimit bearbeiten** erreichst du
die bestehende Budgetverwaltung. Ein Limit gilt für die gesamte Kategorie.
Die historischen Vergleiche nutzen die hinterlegten Budgetwerte und bei
aktiviertem Übertrag die gespeicherten Änderungen. Ohne gespeicherte Historie
wird das aktuelle Limit auch für frühere Monate zum Vergleich verwendet.

Unter **Planung → Flexible Ausgaben im Blick** öffnet **Alle Kategorien**
die Übersicht. Frühere Monate mit dem Zusatz **Ist** wechseln ebenfalls
dorthin. Die Zukunftsmonate bleiben in der Prognose.

### Symbole

Bei Fixkosten, Verträgen und Vorschlägen nutzt die App vorhandene Logos
anhand von Anbieter oder Bezeichnung. Für andere Einträge, Rücklagen und
Sparziele verwendet sie passende lokale Symbole. Die App fragt dafür keine
externen Bilddienste ab.

## Monatsberichte ab 0.19.0

Unter **Heute → Konto & Termine → Monatsbericht** öffnet sich der Vormonat,
sofern dafür Buchungen vorliegen. Andernfalls startet der Bericht mit dem
neuesten verfügbaren Monat. In **Analyse → Monatsbericht** übernimmt er den
ausgewählten Monat, sofern es dafür bereits Buchungen gibt. Du kannst im
Bericht den Monat wechseln. **Zur Monatsanalyse** öffnet die Konsumansicht
für den gewählten Monat.

### Zahlen im Bericht

- **Kontoveränderung** ist die Differenz zwischen allen Ein- und Ausgängen
  im Berichtsmonat. Der Kontostand zu Monatsbeginn ist darin nicht enthalten.
- **Konsum** berücksichtigt Teilbuchungen und zieht zugeordnete Erstattungen
  im Monat des Geldeingangs ab. Geldanlagen und Umbuchungen stehen separat
  unter **Kontobewegungen**. Die Fixkosten umfassen auch mögliche Fixkosten.
- **Vormonatsvergleich** zeigt für vergangene Monate die erfassten Werte
  beider Kalendermonate. Im laufenden Monat reicht der Vergleich bis zum
  letzten erfassten Buchungstag, maximal bis heute. Fehlen im passenden
  Zeitraum des Vormonats Buchungen, entfällt der Vergleich.
- **Kategoriebudgets** verwenden wie die Monatsanalyse die eingerichteten
  Limits einschließlich verfügbarer Überträge. Negative Restbeträge zeigen
  Überschreitungen. Ohne eingerichtete Limits entfällt der Abschnitt.

Maßgeblich sind die im Dashboard vorhandenen Buchungen. Geplante Zahlungen,
zukünftige Umsätze und noch nicht übernommene Überschneidungen des Bankimports
fließen nicht ein. Bereits übernommene Buchungen mit Prüfhinweis zählen mit.
Ein vergangener Monat kann unvollständig sein. Prüfe deshalb das Datum der
letzten Buchung. Spätere Änderungen, etwa an Kategorien oder Budgetlimits,
können einen erneut geöffneten Bericht verändern.

### Drucken und exportieren

**Drucken / PDF** öffnet den Druckdialog des Browsers. Für eine lokale Kopie
„Als PDF speichern“ wählen. Schalte Kopf- und Fußzeilen aus, damit der Browser
keine interne Home-Assistant-Adresse ergänzt. Falls die Companion App keine
Druckfunktion anbietet, öffne das Dashboard im Browser.

**CSV für Excel** lädt eine UTF-8-Datei mit Semikolon als Trennzeichen und
Dezimalkomma herunter. Beide Ausgaben enthalten Beträge und Kategorien,
einschließlich selbst vergebener Kategorienamen. Einzelne Zahlungspartner,
Verwendungszwecke und Kontonummern werden nicht als Felder exportiert.
Bewahre die Dateien geschützt auf. Der Bericht wird im Browser erstellt.
Es gibt keinen automatischen Versand.

## Vermögen ab 0.18.0

Öffne **Heute → Konto & Termine → Nettovermögen**. Auf dem Handy findest du
die Übersicht auch unter **Mehr → Vermögen**, auf dem Desktop direkt in
der Seitenleiste.

### Was zählt zum Nettovermögen?

Von allen erfassten Vermögenswerten zieht die App die offenen Schulden ab.
Standardmäßig übernimmt sie den aktuellen Kontostand aus **Planung**. Er
berücksichtigt den Bankstand oder die manuelle Basis und die seither gebuchten
Umsätze bis heute. Ein Minus auf diesem Konto erhöht die Schulden. Fehlt der
Kontostand, weist die App darauf hin und rechnet nur mit den übrigen Positionen.
Über **Haushaltskonto einrechnen** lässt sich das Konto ausnehmen. Das ändert
weder die Planung noch die Buchungen.

Über **+ Hinzufügen** erfasst du weitere Positionen mit Wert und Stichtag.
Tippe zum Aktualisieren oder Löschen auf eine Position. Bei einer Wertänderung
setzt die App das Datum auf heute, sofern du keinen anderen Stichtag gewählt
hast. Bei manuellen Werten, die älter als 30 Tage sind, erscheint ein Hinweis.

- **ETF & Depot** erfasst den aktuellen Marktwert in Euro. Gib entweder das
  ganze Depot oder die einzelnen Anlagen an. Mit dem optionalen Einstandswert
  zeigt die App die Differenz zum Kaufwert des aktuellen Bestands.
- **Kredit** erfasst die offene Restschuld als positiven Betrag. Mit der
  ursprünglichen Kreditsumme zeigt die App auch, wie viel du getilgt hast.
- **Weiteres Guthaben**, **Immobilie** und **Sonstiger Wert** sind für
  zusätzliche Konten und eigene Schätzwerte vorgesehen.

Kreditstände und Schätzwerte pflegst du von Hand. Für Depotpositionen kannst du ab Version 0.23.0 den Kursabruf aktivieren. Berücksichtige bereits erfasste
Kontoguthaben und Depots jeweils nur einmal. Die App addiert weder Sparziele
noch Sparraten und zieht Kreditraten nicht erneut ab.

### Verlauf festhalten

Mit **Stand sichern** speicherst du für heute die Summen von Vermögenswerten
und Schulden sowie die Auswahl der einbezogenen Bankkonten. Einen
Stand vom selben Tag kannst du nach Bestätigung ersetzen. Über **Gesicherte
Stände** kannst du einzelne Tage entfernen. Das Bearbeiten einer Position
verändert frühere Summen nicht.

Die Grafik zeigt bis zu zwölf aufeinanderfolgende Stände mit derselben
Kontoauswahl einschließlich des aktuellen Wertes. Die angezeigte Änderung
bezieht sich auf den letzten gesicherten früheren Tag. Auch Einzahlungen,
Tilgungen und neu erfasste Positionen verändern diese Summe. Sie ist daher
keine Anlagerendite.

Positionen und Stände sind Teil der gemeinsamen Dashboard-Daten. Freigegebene
Haushaltsmitglieder können sie sehen und bearbeiten. Die JSON-Sicherung enthält
diese Werte. Beim Laden einer älteren Sicherung ohne Vermögensdaten werden
die aktuellen Positionen und der Verlauf wie die übrigen Daten ersetzt.

## Push-Hinweise ab 0.17.0

Der Versand ist zunächst ausgeschaltet. Du brauchst ein Handy, das mit deiner
Home Assistant Companion App angemeldet ist und Benachrichtigungen erlaubt.
Eine Bankverbindung ist dafür nicht erforderlich.

1. Als Besitzer im Dashboard **Mehr → Push-Hinweise** öffnen.
2. **Geräte laden** wählen und das gewünschte Handy auswählen. Fehlt es, in
   Home Assistant unter **Entwicklerwerkzeuge → Aktionen** prüfen, ob eine
   Aktion mit dem Namen `notify.mobile_app_…` für dein Gerät verfügbar ist.
3. Mit **Testnachricht senden** den Empfang prüfen. Der Test sendet sofort eine
   einzelne Nachricht und lässt die automatische Prüfung unverändert.
4. Uhrzeit, Dringlichkeit und Themen wählen und **Push aktivieren** antippen.
   Über **Deaktivieren** kannst du den Versand auch bei nicht erreichbarem
   Handy abschalten.

Die App prüft die Hinweiszentrale einmal am Tag nach Berliner Zeit, auch bei
geschlossenem Browser. Voreingestellt sind 18 Uhr, „Dringend und zu prüfen“
sowie Bank & Konto, Budgets, Verträge und Preischeck. Buchungen lassen sich
zusätzlich auswählen. Es gibt keine Sofortwarnungen. Nur wenn seit der letzten
erfolgreichen Prüfung ein passender Hinweis hinzugekommen ist oder sich geändert
hat, erhältst du die Gesamtzahl der passenden offenen Hinweise. Details siehst
du über die Glocke im Dashboard.

Nach dem Start oder einem laufenden Bankabruf kann die Prüfung bis knapp
30 Minuten später stattfinden. Danach oder bei einem Versandfehler folgt die
nächste Prüfung am nächsten Tag. Eine übersprungene Uhrzeit bei der
Sommerzeitumstellung wird um 3 Uhr nachgeholt. Der Status zeigt, ob Home
Assistant den Auftrag angenommen hat. Den Empfang auf dem Handy kann die
App nicht bestätigen.

Für die Geräteauswahl und den Versand erhält die App mit dem Update Zugriff
auf die Home-Assistant-Core-API (`homeassistant_api`). Die App verwendet den
Supervisor-Zugang ausschließlich auf dem Server. Sie fragt die verfügbaren
Aktionen ab und sendet an genau die gewählte Mobilgerät-Aktion. Über den
Push-Dienst der Companion App können der Titel „Haushaltsdashboard“ und ein
kurzer Text mit der Anzahl sichtbar sein. Namen, Beträge, Kontonummern und
Buchungstexte werden nicht mitgesendet. Gerätewahl, Zeitplan, Versandstatus
und Vergleichswerte liegen im privaten App-Speicher außerhalb des JSON-Exports.

## Preischeck und Sparpotenzial ab 0.16.0

Öffne **Heute → Preischeck** oder **Verträge → Preischeck & Sparpotenzial**.
In der Hinweiszentrale gibt es bei Auffälligkeiten den Filter **Preischeck**.
Über die Suche und die Auswahlliste findest du einzelne Anbieter und Änderungen.
Die Summen oben beziehen sich immer auf alle Anbieter des ausgewerteten Kontos.

### Woraus die Werte entstehen

Die Auswertung prüft laufende Verträge, Fixkosten und regelmäßige Abbuchungen
in typischen Vertragskategorien. Sie berücksichtigt monatliche, zweimonatliche,
vierteljährliche, halbjährliche und jährliche Zahlungen. Sie trennt unter anderem
nach Konto, Vertrag oder Empfänger, Kategorie und erkennbarer Mandatsreferenz.
Mehrdeutige Zuordnungen, aufgeteilte oder als einmalig markierte Buchungen,
Umbuchungen, Anlagen und mit Erstattungen verknüpfte Belastungen bleiben außen vor.
Bei Zahlungsdiensten ist eine eindeutige Vertragszuordnung erforderlich.

- **Mehrfach höher oder niedriger** setzt mindestens zwei aufeinanderfolgende
  gleiche Beträge vor und zwei nach einer Änderung voraus. Lücken, mehrere
  Abbuchungen im selben Monat oder mehr als acht Tage Unterschied beim
  Buchungstag unterbrechen den Vergleich. Für Monatsbeiträge wird die Differenz
  mit zwölf multipliziert, für Quartalsbeträge mit vier.
- **Sparpotenzial** zeigt, was eine Rückkehr zu den früheren Beträgen rechnerisch
  pro Jahr bringen würde. Der frühere Preis muss heute nicht mehr erhältlich sein.
  Eine geänderte Abbuchung kann auch durch Verbrauch oder Leistungsumfang entstehen.
  Die Ansicht berücksichtigt jüngere Änderungen innerhalb der letzten sechs
  Kalendermonate, bei längeren Intervallen bis zu einem Zahlungszyklus plus
  einem Monat zurück. Senkungen erscheinen separat.
- **Prüfen** zeigt unter anderem einzelne Änderungen gegenüber einem stabilen
  Betrag oder einem gespeicherten Plan. Für Jahres- und Halbjahresbeiträge ist
  bereits ein einzelner früherer Betrag als Vergleich möglich. Diese Hinweise
  zählen nicht zum Sparpotenzial.
- Bei einer zum festen Termin erwarteten Zahlung des laufenden Monats prüft
  die App nach drei Kalendertagen, ob eine Zuordnung fehlt. Dafür muss mindestens
  eine Buchung ab diesem Tag vorliegen. Bei einem fehlgeschlagenen Bankabruf
  entfällt dieser Hinweis. Im Kalender kannst du den Termin prüfen.
- **Auffällige Ausgaben** vergleicht automatisch geschätzte flexible Kategorien
  mit dem Median der drei vorherigen vollen Monate. In allen drei Monaten muss
  ein positiver Vergleichswert vorliegen. Bei mindestens 20 Prozent und mindestens
  10 Euro darüber erscheint ein Hinweis. Eigene Budgets behalten ihre separate
  Limitprüfung. Die Differenz wird nicht auf ein Jahr hochgerechnet.

### Ein Angebot vergleichen

Klappe einen Anbieter auf. Bis zu sechs Abbuchungen führen direkt zu den
Buchungsdetails. Trage unter **Angebot vergleichen** den neuen Betrag je
Zahlung im gleichen Rhythmus und etwaige einmalige Kosten ein. Bei 0 Euro
als neuem Betrag lässt sich ein vollständiger Wegfall durchrechnen. Das
erste Jahr berücksichtigt die einmaligen Kosten. Die Folgejahre zeigen
den Unterschied ohne diese Kosten. Kontrolliere Fristen und mögliche
Doppelzahlungen zusätzlich. Beim Schließen der Ansicht werden die Eingaben
verworfen. Erst ein separates Speichern im Vertrags- oder Fixkosteneditor
ändert deine Planung. Die Berechnung verwendet ausschließlich lokale Daten.

## Zahlungskalender ab 0.15.0

Öffne **Heute → Zahlungskalender** oder **Planung → Zahlungskalender**.
Du kannst im aktuellen Monat und elf weitere Monate im Voraus blättern.
Der eingestellte Prognosezeitraum bleibt unverändert. Für frühere Monate siehst
du die vorhandenen Buchungen bis zum ersten erfassten Monat.

Wähle einen Tag für die Einzelbeträge. Tippe auf eine gebuchte Zahlung, um
ihre Buchungsdetails zu öffnen. Die Auswahl **Nur Fixkosten** oder **Nur
ausstehend** passt auch die Summen über dem Kalender an.

- **Grün** steht für gebuchte Zahlungen. Die Summe „Abgebucht“ enthält nur
  Ausgänge. Eine aufgeteilte Buchung erscheint einmal mit ihrem Gesamtbetrag,
  auch wenn sie mehrere geplante Posten abdeckt.
- **Orange** markiert ausstehende Zahlungen. Die Summe „Noch offen“ enthält
  auch überfällige Ausgaben. Für Quartals- und Jahreszahlungen zählt der
  volle Betrag im Fälligkeitsmonat.
- **Blau** zeigt geplante Eingänge. Überfällige Eingänge zählen nicht zum
  erwarteten Betrag.
- **Rot** weist auf überfällige Termine und höhere Abbuchungen hin.
  Bei einer großen Abweichung kann der Kalender eine mögliche Erhöhung
  anzeigen, wenn im aktuellen Monat Empfänger und Kategorie übereinstimmen
  und eine einzelne höhere Abbuchung höchstens fünf Tage vom Termin abweicht.
  Solange die Zuordnung unklar ist, bleibt der Planposten zusätzlich offen.
  Prüfe die Buchung und den Termin vor einer Anpassung der Planung.

Abgeglichene Zahlungen stehen am tatsächlichen Buchungstag. Offene Posten
stehen am ursprünglichen Termin. Ausgeschlossene Termine und Budgets ohne
festes Datum erscheinen nicht im Kalender. Beim Blättern oder Filtern ändert
sich der gespeicherte Haushalt nicht.

## Sparziele und Finanzplanung ab 0.13.0

### Was kann ich heute ausgeben?

„Heute“ zeigt unter dem Monatsrest den Betrag **Frei verfügbar**. Der Hinweis
unter dem Tages- und Wochenbetrag erklärt, welche der beiden Grenzen gilt.
Unter **Wie berechnet sich das?** siehst du die Rechnung einschließlich der
bis zum niedrigsten geplanten Kontostand anfallenden Zahlungen.

- Vom Monatsrest gehen die Sparraten und die offenen Einmalzahlungen des aktuellen Monats ab. Jahresrechnungen stecken schon anteilig in den Verpflichtungen. Die Monatsanteile stehen unter **Planung → Frei nach Rücklagen → Jahresrücklagen**. Bei unteilbaren Beträgen erhalten die ersten Monate des Kalenderjahrs jeweils einen Cent mehr.
- Auf dem Konto muss bis zum nächsten geplanten regelmäßigen Eingang genug Geld für anstehende Zahlungen, geschütztes Guthaben, Puffer und noch offene Sparraten bleiben. Ohne geplanten Eingang gilt das Monatsende. Geld für bereits eingeplante Rechnungen nicht zusätzlich ins geschützte Guthaben eintragen.

Der kleinere Betrag gilt. Ohne Kontostand ist der Wert vorläufig. Ohne eigenes Monatsnetto bleibt das Tagesbudget offen. Das Dashboard verteilt den Betrag einschließlich heute bis zum Tag vor dem Eingang, längstens bis Monatsende. Bei einem Eingang heute zählt der heutige Tag. Der Tageswert wird auf Cent abgerundet. Das Wochenbudget umfasst bis zu sieben verbleibende Tage. Bei einem Fehlbetrag bleiben beide Ausgabenempfehlungen bei null.

Aus diesem Betrag bezahlst du noch deine laufenden Einkäufe. Ein Kategorienlimit erhöht das verfügbare Geld nicht. Prüfe bei alten oder unvollständigen Importen den Kontostand und die geplanten Termine.

### Geld zurücklegen

Über **Heute → Sparziele öffnen** oder **Fixkosten → Meine Sparziele** kannst du ein Ziel anlegen, bearbeiten oder entfernen. Vorhandene Rücklagen werden übernommen und ihre Raten standardmäßig berücksichtigt. Für ein anderweitig finanziertes Ziel kannst du den Haken bei „Sparrate im freien Budget berücksichtigen“ entfernen.

Die automatische Rate verteilt die noch nötige Summe auf die Monate einschließlich des Zielmonats. Eine eigene Rate verändert den voraussichtlichen Zielmonat. Bei verstrichenem Termin wird der Rest sofort fällig. Bereits vorhandenes Sparguthaben gibst du als gesamten Sparstand ein.

**Einzahlung** erhöht den Stand und die Summe der laufenden Monatszahlungen. Eine schon im Monatsbudget enthaltene Ausgabe oder Anlage dort als gebucht markieren. Eine reine Umbuchung zählt im Monatsbudget nicht als Ausgabe. Beispiel mit 100 € Rate und 40 € bereits als Anlage gebuchter Einzahlung — die offene Rate beträgt noch 60 €. Beim Monatswechsel bleibt der Sparstand erhalten. Die Monatszahlung beginnt wieder bei null.

Die Funktion führt keine Überweisungen aus. Der Kontowert geht davon aus, dass eingezahlte Beträge schon vom Konto abgegangen oder im geschützten Guthaben enthalten sind. Beträge und Zuordnung lassen sich über **Bearbeiten** korrigieren.

### Restbudget übernehmen

Öffne unter **Planung** eine Kategorie und aktiviere unter **Eigenes Budget festlegen oder ändern** den Übertrag. Alternativ nutze **Analyse → Kategoriebudgets → Rest übertragen**. Die Rechnung beginnt mit dem Vormonat der Aktivierung. Sie addiert das jeweilige Grundlimit zum positiven Rest und zieht die erfassten Konsumausgaben nach zugeordneten Erstattungen ab. Bei 450 € Limit und 365 € Verbrauch stehen im Folgemonat 535 € zur Verfügung.

Nur abgeschlossene Monate mit Buchungen zählen. Monate ohne Buchungen überspringt das Dashboard. Lückenhafte Importe können den Rest zu hoch erscheinen lassen. Spätere Korrekturen verändern die Berechnung. Defizite werden nicht übertragen. Für künftige Monate gilt zunächst das Grundlimit. Ausschalten oder Löschen des Limits entfernt die Übertragshistorie dieser Kategorie.

### Einen Kauf durchrechnen

Unter **Heute → Kauf prüfen** oder **Planung** einen Preis und einen Tag im gewählten Prognosezeitraum eingeben. Die Simulation zieht den Preis ab diesem Tag einmal ab. Sie zeigt den niedrigsten Kontostand ab Kauf, den Endstand mit und ohne Kauf und die erste Unterschreitung des geschützten Betrags inklusive Puffer. Der aktuelle Spielraum gilt nur für den jeweils betrachteten Budget- oder Kontozeitraum. Die Simulation bleibt lokal und erzeugt keine Buchung.

Die Langzeitprognose berücksichtigt nur terminierte Zahlungen. Laufende Einkäufe und Sparraten ohne festen Zahlungstermin sind im Kontoverlauf nicht enthalten. Die Monatsübersicht zeigt Tiefststand und letzten prognostizierten Tagesstand je Monat. Der erste und letzte Monat können unvollständig sein. Die Hinweiszentrale meldet auch Engpässe nach dem nächsten geplanten Geldeingang.

## Händlerlogos und kompakte Buchungen ab 0.13.1

Die App zeigt passende Bilder neben Buchungen, auf „Heute“ und in den Buchungsdetails von Kategorien. Unter **Buchungen → Kompakt** kannst du zur nach Datum gruppierten Liste wechseln. Bei Sortierung nach Betrag steht das Datum an jeder Buchung. Tippe auf die Zeile, um die Kategorie zu ändern oder weitere Aktionen zu öffnen. Die Mehrfachauswahl verwendet vorübergehend die vollständige Ansicht. Der Browser merkt sich die Anzeige auf diesem Gerät, wenn lokaler Speicher verfügbar ist.

Die App sucht im Empfängernamen nach bekannten Anbietern. Bei PayPal prüft sie zusätzlich den Verwendungszweck. Die Zuordnung ist eine Schätzung. Auch bei einer falschen Erkennung bleiben Empfänger, Kategorie und Betrag unverändert. „Zweck ansehen“ öffnet den Originaltext. Bei unbekannten Empfängern wählt die App ein Symbol für die Kategorie oder Buchungsart. Alle Bilder sind im Add-on enthalten. Die App sendet dafür keine Buchungsdaten oder Suchanfragen an externe Anbieter.

### Bildnachweise

- Die Kategoriesymbole stammen aus [Twemoji](https://github.com/jdecked/twemoji) von Twitter und weiteren Mitwirkenden, über Iconify `@iconify-json/twemoji` 1.2.5. Die SVG-Grafiken sind für die Anzeige lokal verpackt. Es gilt [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Die Markensymbole stammen aus [SVG Logos](https://github.com/gilbarbara/logos) und [Simple Icons](https://simpleicons.org/) über Iconify `@iconify-json/logos` 1.2.21 und `@iconify-json/simple-icons` 1.2.107, jeweils [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Einfarbige Zeichen wurden für den hellen Hintergrund eingefärbt.
- Die Website-Symbole von [ALDI Nord](https://www.aldi-nord.de/favicon.ico) und [Stadtwerke Tecklenburger Land](https://www.swte.de/favicon.ico) sind als lokale PNG-Dateien eingebettet. Marken und Logos gehören ihren jeweiligen Inhabern und dienen der Zuordnung von Buchungen.

## Eigene Logo-Zuordnungen ab 0.13.2

Öffne **Buchungen → Logos prüfen**. „Ohne Firmenlogo“ zeigt dir die Namen, für die noch mindestens eine Buchung ein allgemeines Symbol verwendet. Auch Privatpersonen können hier erscheinen. Die Liste berücksichtigt alle Monate unabhängig von den Filtern der Buchungsliste. Sie enthält weder Beträge noch Verwendungszwecke.

- Wähle ein Logo im Auswahlfeld neben einem Namen. Die Vorschau zeigt sofort die Änderung. **Speichern** übernimmt die Auswahl für den gemeinsamen Haushalt. Das Schließen über das Kreuz verwirft den Entwurf.
- Die Zuordnung gilt für alte und neue Buchungen mit genau diesem Namen. Großschreibung und Leerzeichen am Rand spielen keine Rolle. „Kategoriesymbol“ unterdrückt eine unpassende Erkennung. Unter „Selbst zugeordnet“ kannst du die Auswahl zurück auf „Automatisch“ stellen.
- Bei PayPal wertet die App den jeweiligen Zahlungstext aus. PayPal und Sammelbezeichnungen wie „Lastschrift aus Kartenzahlung“ werden von der gemeinsamen Namenszuordnung ausgenommen.
- Die Option **Consorsbank für ETFs ohne erkannten Anbieter verwenden** ist zunächst ausgeschaltet. Aktiviere sie, wenn deine übrigen ETF-Sparpläne über Consorsbank laufen. Erkannte andere Banken und manuelle Zuordnungen haben Vorrang. Ein Hinweis auf BNP Paribas allein reicht für die automatische Zuordnung zur Consorsbank nicht aus.
- Die App erkennt Tankstellen anhand ihrer Namen. Bei mehrdeutigen Namen wie „star“ oder „Westfalen“ helfen Zusätze wie „Tankstelle“ oder die Kategorie „Tanken“. Bei freien Stationen ohne erkennbare Marke erscheint eine Zapfsäule. Die App fragt keinen Standort ab.

Es werden ausschließlich mitgelieferte Symbole verwendet. Bei der Auswahl bleiben die Bankdaten unverändert. Wie andere Haushaltseinstellungen sind selbst zugeordnete Empfängernamen in der gemeinsamen Sicherung enthalten. Bewahre sie vertraulich auf.

### Weitere Bildnachweise

Die statischen Markenbilder stammen von den folgenden Anbieterseiten und wurden für kleine Bildschirme als PNG eingebettet. Die drei Senderkennzeichen des Beitragsservice stehen im quadratischen Symbol untereinander. Die Zeichen dienen der Identifikation auf dem Kontoauszug. Die Rechte verbleiben bei den jeweiligen Inhabern.

- [Gemeinde Lotte](https://www.lotte.de/), [WAS](https://www.was-vehicles.com/), [Consorsbank](https://www.consorsbank.de/), [Beitragsservice](https://www.rundfunkbeitrag.de/), [Vattenfall](https://www.vattenfall.de/), [DEVK](https://www.devk.de/), [Debeka](https://www.debeka.de/), [VHV](https://www.vhv.de/) und [Ammerländer Versicherung](https://www.ammerlaender-versicherung.de/).
- [freenet](https://www.freenet.de/), [O₂](https://www.o2online.de/), [Nabu Casa](https://www.nabucasa.com/), [OTTO](https://www.otto.de/), [Lidl](https://www.lidl.de/), [EDEKA](https://www.edeka.de/), [IKEA](https://www.ikea.com/de/de/), [Combi](https://www.combi.de/), [famila](https://www.famila-nordwest.de/), [Marktkauf](https://www.marktkauf.de/), [Netto](https://www.netto-online.de/), [Hornbach](https://www.hornbach.de/), [hagebau](https://www.hagebau.de/), [BAUHAUS](https://www.bauhaus.info/) und [OBI](https://www.obi.de/).
- [star](https://www.star.de/), [Shell](https://www.shell.de/), [Aral](https://www.aral.de/), [JET](https://www.jet.de/), [Esso](https://www.esso.de/), [Westfalen und Markant](https://westfalen.com/de/de/mobilitaet-tankstellen/tanken-und-laden/westfalen-tankstellen-in-der-naehe), [Q1](https://www.q1.eu/), [RATIO](https://www.ratio-tankstelle.de/), [Fip](https://www.fip.de/), [bft](https://www.bft.de/), [SCORE](https://www.score-emden.de/), [TotalEnergies](https://services.totalenergies.de/), [AVIA](https://www.avia.de/), [HEM](https://www.hem-tankstelle.de/), [OIL!](https://www.oil-tankstellen.de/) und [Hoyer](https://www.hoyer.de/).
- Crunchyroll stammt aus der oben genannten Sammlung Simple Icons.
