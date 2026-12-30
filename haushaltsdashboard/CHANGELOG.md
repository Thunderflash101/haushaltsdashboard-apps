# Änderungen

## 0.26.0

- **Fixkosten → Alle Buchungen** zeigt Zahlungen über alle Monate. Über **Buchungen** am einzelnen Posten öffnet sich dessen Verlauf mit Monat, Suche, Anzahl und Summe der Abbuchungen.
- Bei ähnlichen Fixkosten und Verträgen erscheint ein Hinweis auf eine mögliche Doppelplanung. Der Vergleich zeigt, welche Zahlungen in beiden Listen auftauchen. Derselbe Buchungsteil zählt in der gemeinsamen Summe einmal.
- Die Ansicht ändert keine Buchungen oder Pläne. Über die Buchungsdetails lässt sich eine Zuordnung prüfen und ändern.

## 0.25.0

- Unter **Buchungen → Zuordnungen prüfen** lassen sich Abbuchungen eines Empfängers über alle Monate auswählen, vorab vergleichen und gemeinsam einem Vertrag oder Fixkostenposten zuordnen. Manuelle Änderungen und geprüfte Buchungen bleiben bei der Vorschlagsauswahl geschützt.
- Auch eine einzelne Buchung kann direkt zwischen Vertrag und Fixkostenposten wechseln. Kategorie und Fixkostenstatus werden mit übernommen. Die letzte Änderung kann unter Buchungen rückgängig gemacht werden.
- Neue Bank- und CSV-Importe berücksichtigen Empfänger, Verwendungszweck, bekannte Mandatsreferenzen, Zahlbetrag und Rhythmus. Uneindeutige Treffer werden zur Prüfung markiert. Bestehende Buchungen werden beim Update nicht umgeschrieben.

## 0.24.2

- Bei Trade Republic zählt der sonstige Euro-Saldo (OTHR) als Cash des Verrechnungskontos, wenn kein aktueller Buchsaldo vorliegt. Pro Konto zählt genau ein Betrag. Der Schalter für die Aufnahme ins Vermögen bleibt wirksam.
- Das Update übernimmt den letzten passenden Stand aus Version 0.24.1 ohne erneute Bankfreigabe. Unter **Bankverbindung** und **Vermögen** ist der Cash-Bestand gekennzeichnet.

## 0.24.1

- Liefert ein Zusatzkonto keinen aktuellen Buchsaldo, zeigen **Vermögen** und **Bankverbindung** weitere gemeldete Eurobeträge mit Saldoart und Datum. Diese Angaben verändern die Vermögenssumme nicht.
- Meldet Enable Banking eine abgelaufene oder widerrufene Sitzung, zeigt die App **Bankfreigabe erneuern**. Der automatische Abruf für dieses Konto pausiert bis zur Erneuerung.

## 0.24.0

- Zusatzkonten zeigen Fehler beim Abruf von Salden und Umsätzen getrennt an. Bei einem fehlgeschlagenen ersten Abruf steht künftig „Noch kein erfolgreicher Umsatzabruf“. Das überflüssige „null“ vor den Schaltflächen entfällt.
- Bei neuen und erneuerten Zusatzkonten fordert die App ausdrücklich Lesezugriff auf Salden und Umsätze an. Bestehende Verbindungen bleiben erhalten.
- Wenn ein aktueller gebuchter Saldo fehlt, erscheint ein von der Bank gemeldeter verfügbarer Betrag separat auf der Bankseite. Er verändert das Vermögen nicht.
- Eurobeträge mit zusätzlichen Nullen nach der Centstelle können eingelesen werden. Die App rundet keine Bruchteile eines Cents.
- Unter **Mehr → Bankverbindung → Benutzer & Rollen** kann der Besitzer einem freigegebenen Benutzer die Rolle **Bankverwalter** geben und sie wieder entziehen.
- Bankverwalter können Konten verbinden, Bankfreigaben erneuern und Salden und Umsätze abrufen. Benutzerverwaltung, Schlüssel, Trennen von Konten und Einstellungen bleiben beim Besitzer.
- Bestehende Mitglieder behalten beim Update ihre bisherigen Rechte. Ein Rollenwechsel lässt bestehende Konten und Buchungen unverändert.

## 0.23.1

- Die Bankseite zeigt deine Rolle im Dashboard. Der Besitzer kann direkt zu den Zusatzkonten springen. Unter „Benutzer auf zwei Geräten vergleichen“ siehst du die letzten sechs Zeichen deiner eigenen Benutzerkennung.

- **Alle Konten aktualisieren** ruft das Haushaltskonto und die verbundenen Zusatzkonten gemeinsam ab. Bei aktiver Automatik beginnt der Abruf direkt nach der Freigabe eines Zusatzkontos.
- Der Kontostand eines Zusatzkontos kann sich auch dann aktualisieren, wenn die Umsatzliste fehlt. Die Bankseite zeigt beide Abrufzeiten getrennt an.
- Vorhandene Freigaben bleiben erhalten. Unter **Vermögen** siehst du, ob die Automatik aktiv ist und wie oft sie die Konten abfragt.

## 0.23.0

- Unter **Bankverbindung → Zusatzkonten** kannst du weitere EUR-Konten über Enable Banking freigeben, abrufen und einzeln trennen. Die bisherige Haushaltsverbindung bleibt bestehen.
- **Vermögen** zeigt die Salden und Umsätze der Zusatzkonten mit Monatsfilter. Eigene Überweisungen werden bei bekannter Gegen-IBAN als Umbuchung erkannt. Zinsen und Dividenden werden anhand der Buchungstexte geschätzt.
- Für ETF- und Depotpositionen kannst du Trade Republic oder Consorsbank zuordnen und optional EUR-Kurse von Yahoo Finance aktivieren. Stückzahlen pflegst du selbst. Die App zeigt Kursänderungen seit Monatsbeginn und den Unterschied zum Einstandswert.
- Eigenes lokales TR-Symbol für Trade Republic.

## 0.22.0

- Einheitliche Auswahlmenüs im Dashboard und in der Bankeinrichtung. Die Liste zeigt die aktuelle Auswahl mit einem Häkchen und passt sich dem hellen oder dunklen Design an.
- Längere Listen, Kategorien, Logos und Banken lassen sich direkt durchsuchen. Kategorien und Firmenlogos haben eine Bildvorschau.
- Die Auswahl funktioniert auch innerhalb geöffneter Dialoge. Beim Bearbeiten einer Serie kannst du weiterhin einen eigenen Kategorienamen eingeben.

## 0.21.1

- Geöffnete Buchungskarten bleiben nach einem Wechsel von Kategorie, Art oder Fixkostenstatus offen. Auch bei einem aktiven Kategoriefilter ist **Geprüft** weiter erreichbar.
- Die Auswahl in Buchungen passt sich dem hellen und dunklen Design an. Kategorien haben eine Suche, Symbole und ein Häkchen für die aktuelle Auswahl.

## 0.21.0

- **Budgets** zeigt Monatsbalken für den Gesamtkonsum und jede Kategorie. Die Farben und der Eurobetrag zeigen, wie weit der gewählte Monat über oder unter dem Durchschnitt der sichtbaren Vormonate liegt.
- Der laufende Monat erhält zusätzlich einen Vergleich bis zum gleichen Buchungstag. Der gewählte Monat und Monate ohne Daten zählen nicht zum Durchschnitt.
- In den Kategoriedetails öffnet ein Tipp auf einen Balken die Buchungen des Monats. Zur Auswahl stehen 3, 6 und 12 Monate, voreingestellt sind 6 Monate.

## 0.20.0

- Neuer Menüpunkt **Budgets** direkt neben **Heute** auf dem Handy und in der Seitenleiste. Die Übersicht zeigt alle Kategorien, auch ohne eingetragenes Limit oder ohne Ausgaben im gewählten Monat.
- **Monatsstand** zeigt Ist, Limit, Restbetrag und Durchschnitt. **Verlauf** vergleicht 3, 6 oder 12 Monate. Ein Tipp auf einen Monatsbetrag öffnet die zugehörigen Buchungen.
- Die Monatsauswahl berücksichtigt die gesamte Buchungshistorie. Auch aus der Planung sind ältere Monate erreichbar.
- Firmenlogos und Kategoriesymbole ergänzen Fixkosten, Jahresrücklagen, Sparziele, Verträge und Vertragsvorschläge.

## 0.19.0

- Unter **Heute → Konto & Termine** und **Analyse** gibt es einen Monatsbericht mit Kontoveränderung, Konsum nach Erstattungen und Budgetübersicht.
- Der Bericht zeigt, in welchen Kategorien sich die Ausgaben gegenüber dem Vormonat am stärksten verändert haben. Beim laufenden Monat vergleicht er den Zeitraum bis zum letzten erfassten Buchungstag.
- Über **Drucken / PDF** oder **CSV für Excel** kannst du die Zusammenfassung lokal speichern. Die App verschickt keine Berichte und benötigt keine neuen Berechtigungen.

## 0.18.0

- **Vermögen** zeigt Guthaben, Depots, Immobilien, sonstige Werte und offene Kredite. Die Startseite **Heute** zeigt das Nettovermögen unter **Konto & Termine**.
- Die Planung liefert den aktuellen Stand des Haushaltskontos. Du kannst das Konto aus der Berechnung herausnehmen. Sparziele, Sparraten und Kreditraten zählen nicht doppelt.
- Manuelle Depotwerte und Restschulden lassen sich mit Einstandswerten und ursprünglichen Kreditsummen vergleichen. Gesicherte Tagesstände bleiben im Verlauf und in der JSON-Sicherung erhalten.

## 0.17.0

- Unter **Mehr → Push-Hinweise** kann der Besitzer ein Handy der Home Assistant Companion App auswählen und eine Testnachricht senden. Der automatische Versand ist standardmäßig aus.
- Themen, Dringlichkeit und Uhrzeit der täglichen Prüfung sind wählbar. Bei neuen oder geänderten Hinweisen wird nur die Anzahl der offenen Hinweise übermittelt.
- Die App benötigt dafür neu Zugriff auf die Home-Assistant-Core-API. Einstellungen und Versandstatus bleiben außerhalb der Dashboard-Sicherung.

## 0.16.0

- Neuer **Preischeck** unter **Heute** und **Verträge** mit letzten Abbuchungen, Preisverlauf und einem Vergleichsrechner für alternative Angebote.
- Wiederholte Erhöhungen und Senkungen werden getrennt auf ein Jahr hochgerechnet. Eine einzelne Abweichung bleibt ein Prüfhinweis.
- Die Hinweiszentrale meldet Preisänderungen, möglicherweise ausgebliebene Zahlungen und ungewöhnlich hohe flexible Ausgaben. Die Auswertung läuft lokal und ändert keine Pläne oder Buchungen.

## 0.15.0

- Neuer Zahlungskalender unter **Heute** und **Planung** mit Firmenlogos, Tagesdetails und Filtern für Fixkosten und ausstehende Zahlungen.
- Gebuchte Beträge, offene Termine, erwartete Eingänge und Prüfhinweise sind farblich gekennzeichnet. Die Monatsansicht berücksichtigt auch Quartals- und Jahreszahlungen.
- **Frei verfügbar** zeigt auf der Startseite den Betrag für heute und bis zu sieben Tage. Die aufklappbare Berechnung erklärt den Einfluss von Kontostand, Terminen, Sparraten und Sicherheitspuffer.

## 0.14.0

- Unter **Buchungen → Serien prüfen** lassen sich Abbuchungen nach Empfänger, Betrag und Verwendungszweck unterscheiden. Wiederkehrende Stichwörter und manuelle Entscheidungen helfen bei der Zuordnung.
- Eine Vorschau trennt die Auswahl bisheriger Buchungen, die Regel für künftige Bank- und CSV-Importe und die optionale Anpassung des Fixkostenplans. **Rückgängig** nimmt den letzten Schritt zusammen zurück.
- Die Prüfung erkennt monatliche, vierteljährliche, halbjährliche und jährliche Zahlungen. Sie warnt vor möglichen doppelten Fixkosten und berücksichtigt verknüpfte Verträge.

## 0.13.2

- 74 Anbieterlogos, darunter Gemeinde Lotte, WAS, Consorsbank, DEVK, Rundfunkbeitrag, Vattenfall, freenet Mobil, Hornbach, hagebau und 17 Tankstellenmarken.
- Lidl, EDEKA, IKEA, Shell und Aral erscheinen im hellen und dunklen Design mit ihren farbigen Logos.
- **Buchungen → Logos prüfen** zeigt Namen ohne erkanntes Firmenlogo. Du kannst Logos für einen Namen festlegen, die Automatik wiederherstellen und optional Consorsbank für ETFs ohne erkannten Anbieter wählen.

## 0.13.1

- 37 lokal gespeicherte Anbieterlogos und 33 Symbole für Kategorien und Buchungsarten in der Buchungsliste, den Details, der Budgetansicht und auf „Heute“.
- Die neue Ansicht **Buchungen → Kompakt** gruppiert Buchungen nach Datum und hebt Eingänge grün hervor. Ein Tipp auf die Zeile öffnet die Bearbeitung.
- PayPal-Zahlungen zeigen bei erkanntem Händler dessen Logo. Alle Zuordnungen laufen lokal und lassen die Buchungsdaten unverändert.

## 0.13.0

- „Heute“ zeigt den Betrag nach Rücklagen, das Tages- und Wochenbudget, die Reichweite bis zum nächsten regelmäßigen Eingang und die drei größten geplanten Ausgaben der nächsten 30 Tage.
- Aus den bisherigen Rücklagen werden Sparziele mit Fortschritt, Einzahlungen, Monatsrate und voraussichtlichem Zielmonat.
- Pro Kategorie lässt sich ein positiver Rest in den nächsten Monat übertragen. Jahresrechnungen sind als Monatsanteile mit Centausgleich sichtbar.
- Die Kontoprognose reicht wahlweise sechs oder zwölf Monate weit. Die Hinweiszentrale meldet drohende Engpässe. „Kauf prüfen“ zeigt die Folgen einer Anschaffung, ohne eine Zahlung zu speichern.

## 0.12.0

- Die Glocke öffnet alle Hinweise nach Dringlichkeit und Bereich. „Heute“ zeigt die drei wichtigsten Hinweise.
- Budgethinweise ab 80 Prozent inklusive geplanter Zahlungen, offene Kostenbeteiligung, Vertragsfristen, Bankfreigabe, Abruffehler und mögliche Importdubletten.
- Buchungen auf schmalen Bildschirmen als Karten mit ausklappbaren Details. Die Darstellung lässt sich auf dem Smartphone unter „Mehr“ ändern.
- Suche nach Betrag, Sortierung, Saldo der Treffer und Schnellfilter für „Sonstiges“ und Prüffälle.
- Kategorievorschläge einzeln annehmen, mehreren ausgewählten Buchungen eine Kategorie zuweisen und die letzte unterstützte Änderung rückgängig machen.

## 0.11.0

- „Heute“ zeigt zuerst den Monatsrest aus der Planung. Die Berechnung lässt sich aufklappen.
- Direkt zu Budgetdetails, Prüffällen, offener Kostenbeteiligung, Vertragsfristen und den letzten Buchungen springen.
- Kontostand und geplante Zahlungen der nächsten sieben Tage getrennt vom Monatsbudget anzeigen.
- Auf dem Smartphone bleiben Heute, Buchungen, Analyse, Planung und Mehr am unteren Rand erreichbar.
- Bankverbindung, CSV-Import und Sicherungen unter „Mehr“ gebündelt. Die bisherige Auswertung und die Einkommensfelder bleiben unter „Gesamtauswertung & Einkommen“ erreichbar.

## 0.10.1

- Neue Verträge lassen sich auch über eine lokale HTTP-Adresse speichern. Die Vertragskennung kann nun auch in Browsern ohne crypto.randomUUID erzeugt werden.

## 0.10.0

- Darstellung wählen: Automatisch, Hell oder Dunkel, im Dashboard und auf der Bankseite.
- Auswahl pro Browser speichern; automatische Anpassung an das erkennbare Home-Assistant-Farbschema, sonst an die Geräteeinstellung.
- Dunkle Karten, Tabellen, Formulare, Buchungsdetails und Diagramme mit lesbaren Beschriftungen.
- Darstellung ändert keine Finanzdaten oder Berechnungen.

## 0.9.0

- Hauptbudget auf das Konto der ersten Person ausrichten: eigenes Netto plus tatsächliche Eingänge statt Summe beider Nettoeinkommen.
- Zweites Netto nur für die proportionale Kostenaufteilung verwenden; kein fiktiver Eingang oder Vorschuss des Soll-Anteils.
- Kostenbeteiligungen in den Buchungsdetails und in der Buchungsart zuordnen.
- Optional den vollständigen Absendernamen für vorhandene unzugeordnete und neue Importbuchungen merken; Einzel-Ausnahmen bleiben erhalten.
- Soll-Anteil, eingegangene Beteiligung, offenen Betrag und Mehrzahlung separat anzeigen.
- Eigene Umbuchungen, Erstattungen und bereits berücksichtigtes Gehalt nicht als zusätzliches Einkommen doppelt zählen.
- Private Pläne der zweiten Person nicht als eigene Kontoabgänge planen; tatsächliche Zahlungen für sie bleiben berücksichtigt.

## 0.8.0

- Keine Tagesverteilung flexibler Monatskosten mehr: Kurve und Tagesdetails enthalten nur Terminzahlungen.
- Separate Budgetkarten unter Planung mit Monatswert, Verbrauch, Rest, Fortschrittsbalken und Überschreitungen.
- Details mit monatlichem Säulendiagramm, Berechnungsgrundlage und anklickbaren Buchungen.
- Eigene Kategorienbudgets direkt in Planung anlegen, ändern oder entfernen.
- Automatische flexible Durchschnittswerte und eigene Kategorie-Limits getrennt kennzeichnen.
- Zugeordnete Erstattungen auch in den historischen flexiblen Durchschnitt einrechnen.
- Bestehende Budgets behalten ihren Bezug auf die gesamte Kategorie; Fixkosten und Terminposten werden einmal berücksichtigt.
- Monatsbudget nach Verpflichtungen und persönliche Kostenzuordnungen bleiben erhalten.

## Repository-Pflege (ohne neue App-Version)

- Sicherheitsregressionen für Zugriffsschutz, Geheimnisse, Dateirechte und Datenhaltung.
- Gitleaks-Prüfung der Git-Historie mit verifiziertem Werkzeug und Erkennungs-/Maskierungskontrolle.
- Dependabot für GitHub Actions und Docker; Actions auf Commit-SHAs festgelegt.
- Optionale Pre-commit-Hooks, CI-Statusanzeigen und aktualisierte Sicherheits-/Update-Dokumentation.
- Die installierbare App bleibt 0.7.0; dieses Paket erfordert kein NUC-Update.

## 0.7.0

- Monatsbudget aus Nettoeinkommen minus Verträgen und Fixkosten; keine Reservierung geschätzter flexibler Ausgaben.
- „Davon noch übrig“ berücksichtigt bereits importierte flexible Ausgaben und Anlagen.
- Kostenzuordnung „Gemeinsam“, „Nur Person 1“ oder „Nur Person 2“ für Verträge und Fixkosten.
- Persönliche Monatsbudgets nach eigenem Einkommen, anteiligen gemeinsamen und eigenen Verpflichtungen.
- Verträge unabhängig von der Kostenzuordnung in der Fixkostenliste ein- oder ausblenden.
- Verknüpfte Verträge und Fixkosten werden einmal berücksichtigt. Quartals- und Jahreszahlungen zählen mit Monatsanteilen.
- Monatsnetto direkt in der Budgetansicht bearbeiten; fehlende Einkommen werden nicht als 0 € angenommen.
- Kontostandsprognose und Bankeingänge bleiben unabhängig von der Budgetrechnung.

## 0.6.1

- Vollständiger Verwendungszweck über „Zweck ansehen“ auch am Handy lesbar und kopierbar.
- Bei üblichen PayPal-Referenzpräfixen Händlertext zuerst anzeigen; Rohdaten bleiben unverändert.
- Buchungen direkt mit einem bestehenden oder neu angelegten Vertrag verknüpfen.
- Manueller Zuordnungsmodus für Verträge ohne eindeutigen Händlertext.
- Allgemeine PayPal-Suchbegriffe ordnen nicht pauschal alle PayPal-Zahlungen einem Vertrag zu.
- Explizite Vertragslinks bleiben beim Import erhalten und verhindern doppeltes Einplanen.
- Kompaktere Aktionsspalte in der Buchungstabelle.

## 0.6.0

- Neuer Bereich „Verträge“ mit Monats-/Jahreskosten, Suche und Filtern.
- Vorhandene Fixkosten und erkannte regelmäßige Zahlungen als Vertragsvorlage übernehmen.
- Anbieter, Vertragsnummer, Zahlbetrag, Rhythmus, Laufzeit und Kündigungsangaben pflegen.
- Fristen aus eigenen Angaben oder exaktem Datum; Hinweise auch in der Übersicht.
- Preisverlauf aus passenden Abbuchungen, Abweichung zum gespeicherten Betrag und Übernahme des letzten Zahlbetrags.
- Kalenderexport für Fristen mit lokaler Erinnerung.
- Verträge ersetzen verknüpfte Fixkosten in Prognose und Aufteilung; kein doppelter Ansatz.
- Gekündigte Verträge bis zum Enddatum einplanen, beendete Verträge archivieren.
- Keine Kündigung wird versendet; bestehende Buchungen bleiben erhalten.

## 0.5.1

- Eigener Monatsrahmen: gebuchte plus erwartete Monatseinnahmen minus gesamte geschätzte Monatskosten.
- Unabhängig von Anfangsguthaben, geschütztem Guthaben und Liquiditätspuffer.
- Fixkosten, flexible Kosten, Anlagen/Überträge sowie gebuchte/offene Beträge getrennt nachvollziehbar.
- Übersicht zeigt den freien Monatsrahmen; Kontostandsprognose bleibt zusätzlich vorhanden.
- Roadmap mit erledigten und noch offenen Erweiterungen dokumentiert.

## 0.5.0

- Automatisches Lernen aus der lokalen Buchungshistorie, standardmäßig aktiv und abschaltbar.
- Fehlende Zahlungsrhythmen, Fälligkeitsmonate und Termine vorhandener Fixkosten aus wiederkehrenden Abbuchungen ableiten.
- Regelmäßige Vertragsabbuchungen und Gehaltseingänge automatisch in der Prognose berücksichtigen.
- Flexible Monatskosten aus bis zu sechs vergangenen Vergleichsmonaten schätzen; laufenden Monat und ersten Importmonat auslassen.
- Seltene Händlerausgaben aus allgemeinen Kategorien ausschließen und große Monatsausreißer begrenzen.
- Manuelle Budgets, Termine und Einkommenspläne behalten Vorrang.
- Erklärung mit Quellbuchungen, Vergleichsmonaten, Schätzwert und Erkennungsstufe.
- Muster ausschließbar; einzelne Buchungen als einmalig vom Lernen ausnehmen.
- Zusätzliche Algorithmus- und Browserprüfungen mit synthetischen Daten.

## 0.4.1

- Hinweise zur Prognose kompakt zusammengefasst, Details standardmäßig eingeklappt.
- Direkte Aktionen für Kontostand, Fixkostentermine, Budgets und Einkommenspläne.
- Fehlende Fixkostentermine direkt aus einem Hinweis bearbeiten.
- Verfügbarer Betrag bei offenen Hinweisen als „Vorläufig frei“ gekennzeichnet.
- Keine automatische Änderung vorhandener Finanzdaten oder Planwerte.

## 0.4.0

- Neuer Bereich „Planung“: Kontostandsprognose für 30, 60 oder 90 Tage mit anklickbaren Tagesständen.
- „Rechnerisch frei“ bis vor dem nächsten geplanten regelmäßigen Kontoeingang, einschließlich geschütztem Guthaben und Sicherheitspuffer.
- Ausgangspunkt: gebuchter Bankkontostand (ITBD/CLBD) oder manuell eingetragener Kontostand mit Stichtag.
- Offene Fixkosten, einmalige Zahlungen und verbleibende Kategoriebudgets; bereits gebuchte Zahlungen werden abgeglichen.
- Einkommenspläne mit festen Beträgen oder monatlichem Netto einer Person; zukünftige Monatsnettos direkt eintragbar.
- Fehlende Monatsnettos sind erkennbare Schätzungen und standardmäßig aus der Prognose ausgeschlossen.
- Keine automatische Annahme, dass das Einkommen einer zweiten Person auf das Haushaltskonto fließt.
- Einmalige Planposten und „Nicht mehr erwarten“ ohne Veränderung echter Buchungen.
- Zusätzliche Rechen-, Speicher- und Browsertests mit synthetischen Daten.

Reguläres Update derselben App. Rückleitungs-Integration weiterhin 0.2.0.

## 0.3.0

- Monatsanalyse „Warum war dieser Monat teuer?“ mit Vormonat, Vorjahr und Durchschnitt der vorherigen zwölf Kalendermonate.
- Anklickbare Kostentreiber und Entlastungen mit aktuellen und früheren Einzelbuchungen.
- Fehlende Monate bleiben fehlend; unvollständige Monate können bis zum gleichen Buchungstag verglichen werden.
- Teilbuchungen mit eigenem Fix-/Flexstatus, konsistent in Monatszahlen, Budgets und Fixkostenabgleich.
- Erstattungen ganz oder teilweise einer Originalbuchung und deren Kategorien zuordnen; Schutz vor Übererstattung.
- Erstattungen senken die Konsumausgaben im Monat des Geldeingangs. Der Kontosaldo und rohe Kontoabgänge bleiben unverändert.
- Gegenbuchungen von Umbuchungen verknüpfen; Anlagen und eingehende Umbuchungen von Konsum bzw. Einkommen unterscheiden.
- Alle Zuordnungen lassen sich lösen. Bestehende Buchungen werden dabei nicht gelöscht.
- Gemeinsame Rechen- und Validierungslogik für Browser und Server sowie zusätzliche Finanz- und Browsertests.

Reguläres Update derselben App. Die Rückleitungs-Integration bleibt bei 0.2.0;
Bankverbindung und Daten müssen nicht neu eingerichtet werden.

## 0.2.0

- Erste für ein App-Repository vorbereitete Version.
- Persönliche Startbuchungen und Kontonummern aus dem Programm entfernt.
- Application ID, Rücksprungadresse und Haushaltskonto lokal konfigurierbar.
- Anzeigenamen für die beiden Personen einstellbar.
- Bestehende Finanz-JSONs weiterhin importierbar.
- Prüfziffernkontrolle der eingegebenen IBAN.
- Genauere Prüfung der freigegebenen HA-Benutzerkennungen.
- Kalte HA-App-Sicherungen.
- Automatische Tests, Privacy-Audit und Container-Bau als GitHub-Workflow.

Die separat installierte Rückleitungs-Integration 0.2.0 kann auf eine andere
interne App-Adresse umgestellt werden. Sie muss bei der Migration aktualisiert
werden. Die lokale App wird nicht automatisch in die Repository-App umgewandelt.
