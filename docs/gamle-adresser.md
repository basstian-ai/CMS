# Gamle nettadresser

WordPress-lenker med `?p=ID` og `?page_id=ID` går til den importerte siden, nyheten eller talen på samme nettsted. Oppslaget bruker bare kilde-ID-er fra den offentlige utgaven. En ukjent ID eller flere motstridende ID-er gir 404. Et gammelt WordPress-søk går til nettstedets søkeside. Historiske ruter som /program, /podcast og skolens /soknadskjema har egne permanente videresendinger. Publiserte innholdsstier beholdes i CMS.

Kirkens tidligere testsider /taletest og /kalendertestelvanto gir 410. Andre ukjente ruter gir 404. Den originale RSS-adressen, begge historiske lydkataloger og beskyttede ruter behandles av sine egne endepunkter.

Etter ny kildeimport kjøres `python3 scripts/import-legacy-urls.py` fra prosjektmappen. Skriptet oppdaterer `data/legacy-urls.json` fra publiserte ID-er, godkjent bildeutvalg og WordPress-eksportene. Eldre bildestørrelser og kjente vedleggs-ID-er for de gjennomgåtte bildene viser til den kontrollerte lokale filen. Uavklarte vedlegg, skjemasvar og privat innhold holdes utenfor. Opphavet til kirkens og skolens logoer og forsidebilder er angitt i skriptet. `npm test` kontrollerer alle registrerte mål og at ingen medieadresse videresender til seg selv.
