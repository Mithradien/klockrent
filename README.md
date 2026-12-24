<img src="public/icon.svg" alt="" width="72">

# Klockrent

**Stämpla in, stämpla ut.** En liten app för den som vill hålla koll på sin egen arbetstid i mobilen. Den körs i Docker hos dig, för en person per installation. [In English](#in-english)

## Vad den gör

- Lägg in dagens och morgondagens arbetstider, eller planera vecka för vecka: kopiera föregående vecka, fyll mån–fre på en gång och markera lediga dagar.
- Stämpla in och ut. Stämplar du in före starttiden väljer du själv om den tiden är plustid eller inte räknas.
- Efter sluttiden väljer du själv om tiden är plustid eller inte räknas.
- Skriv in rasten när du stämplar ut, eller stämpla den under dagen.
- Lägg in ledighet för en dag eller en period: betald ledighet, semester, sjuk/VAB eller obetald ledighet.
- Svenska helgdagar markeras automatiskt och ger ingen minustid. Du väljer om julafton, nyårsafton och midsommarafton är vanliga dagar, halvdagar eller lediga.
- Se schemalagd tid, godkänd arbetstid, ledighet, saldo och kvarvarande övertid per vecka och månad, bredvid det schema som gällde varje dag. Ladda ner månaden till Excel.
- På datorn finns en översikt med grafer per vecka, månad och år. Den uppdateras direkt när du stämplar i telefonen.
- Enkel vy för den som ser dåligt: svartvitt med stor text och stora knappar, där du kan tala in dagens arbetstid.
- Utan täckning sparas dina tider i telefonen och skickas när servern går att nå igen.

## Enkel vy

Tryck på "Enkel vy / Högkontrast" på Idag, i översikten eller på inloggningssidan, eller lägg till `#enkel` efter adressen. Appen öppnas sedan i samma vy tills du väljer "Tillbaka till vanliga vyn". Du kan byta mellan svart och vit bakgrund.

Tryck på "Tala in tid" och säg till exempel "börjar halv åtta, slutar fyra, rast 30 minuter". Kontrollera tiderna och tryck på Spara. De sparas som dagens inlagda arbetstid, precis som när du skriver in den. Dina stämplingar ändras inte.

Röstinmatningen kräver https och en webbläsare med stöd för den, till exempel Chrome eller Safari. Klockrent tolkar texten i webbläsaren, men webbläsaren kan skicka ljudet till sin egen taltjänst för att göra om det till text. Utan röststöd skriver du tiden i stora fält.

## Installera

Klistra in [docker-compose.yml](docker-compose.yml) som en stack, till exempel i Portainer, och sätt miljövariabeln `KLOCKRENT_PASSWORD`. Eller i en terminal, i samma mapp som filen:

```sh
echo "KLOCKRENT_PASSWORD='ditt-eget-lösenord'" > .env
docker compose up -d
```

Öppna sedan `http://din-server:8080` i telefonen och logga in. Välj "Lägg till på hemskärmen" i webbläsaren så öppnas Klockrent som en app.

| Variabel | Betydelse | Förval |
| --- | --- | --- |
| `KLOCKRENT_PASSWORD` | Lösenordet till appen, minst 8 tecken. Byter du det loggas alla telefoner ut. | krävs |
| `KLOCKRENT_RAST` | Rast i minuter som föreslås för en ny dag. | `60` |

Vill du bygga själv: `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`

### Använda den utanför hemmet

Lägg den bakom en omvänd proxy med https, till exempel Caddy, Traefik eller Nginx Proxy Manager, eller använd VPN. Över vanlig http skickas lösenordet i klartext, och stödet för att starta appen utan täckning fungerar inte. Proxyn ska skicka `X-Forwarded-Proto` och Klockrent behöver en egen adress, som `klockrent.example.com`, inte en undermapp.

Exempel för nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

### Säkerhetskopiera

Allt ligger i volymen `klockrent-data`. Stoppa containern innan du kopierar den:

```sh
docker compose stop
docker compose cp klockrent:/data ./klockrent-kopia
docker compose start
```

## Så räknas tiden

| Läge | Vad som händer |
| --- | --- |
| Du stämplar in före starttid | Du väljer plustid eller "räknas inte". Utan val räknas tiden från starttiden |
| Du kommer sent | Tiden räknas från stämplingen, utan avrundning |
| Du stämplar ut efter sluttid | Du väljer plustid eller "räknas inte" |
| Du kommer sent eller går tidigare | Mellanskillnaden blir minustid och kvittas mot plustiden i saldot |
| Dagen har ledighet | Ledigheten fyller ut det som saknas mot schemat, hela eller delar av dagen. Den ger aldrig minustid |
| Dagen är en röd dag | Schemat räknas som uppfyllt, så dagen ger ingen minustid och all stämplad tid inom schemat blir plustid. Tid efter sluttiden väljer du som vanligt. Du kan ändra en enskild dag till vanlig arbetsdag eller halvdag |
| Dagen är en halvdag | Halva schemat räknas som ledigt. Arbete utöver den andra halvan blir plustid |
| Saldo | Plustid minus minustid. Det som är kvar över noll är kvarvarande övertid |
| Schemalagd dag utan stämpling | Visas som "inte stämplat än" och påverkar inte saldot |
| Rasten är inte ifylld | Dagens inlagda rast dras av och dagen markeras |
| Sluttiden är före starttiden | Passet slutar dagen efter |

## Utveckla

Kräver Node 24.2 eller senare och inga paket. `KLOCKRENT_PASSWORD=utveckling npm start` startar appen och `npm test` kör testerna. Tidsräkningen och helgdagarna finns i [public/calc.js](public/calc.js) och tolkningen av talade tider i [public/tal.js](public/tal.js).

En push kör bara testerna. Docker-imagen byggs när du skapar en versionstagg, till exempel `git tag v1.2.0 && git push origin v1.2.0`, eller startar "Testa och bygg" manuellt under Actions.

## In English

Klockrent is a small self-hosted time clock for one person, made for phones. The interface is in Swedish. Plan your shifts, clock in and out, add your break afterwards, and choose whether time after your shift counts as overtime. On a computer you also get a live dashboard with charts. A high-contrast view with large text and Swedish voice input is available at `#enkel`.

Paste [docker-compose.yml](docker-compose.yml) as a stack, set `KLOCKRENT_PASSWORD` (at least 8 characters), and open port 8080. `KLOCKRENT_RAST` is the default break in minutes. Data is kept in the `klockrent-data` volume. Put it behind an HTTPS reverse proxy if you use it outside your home network.

## Licens

[MIT](LICENSE). Typsnitten Inter och Space Grotesk har [egna licenser](public/fonts).
