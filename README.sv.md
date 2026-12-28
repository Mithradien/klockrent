<img src="public/icon.svg" alt="" width="72">

# Klockrent

[English](README.md) · **Svenska**

**Stämpla in, stämpla ut.** En liten app för den som vill hålla koll på sin egen arbetstid i mobilen. Den körs i Docker på din egen server, för en person per installation.

> **Gränssnittet finns bara på svenska**, och helgdagarna följer den svenska kalendern.

## Funktioner

**Tidsstämpling**
- Stämpla in och ut med ett tryck. Stämpla rasten under dagen, eller fyll i den när du stämplar ut.
- Tid före starttiden och efter sluttiden blir plustid bara om du väljer det.
- Nattpass som slutar dagen efter fungerar.
- Utan täckning sparas dina tider i telefonen och skickas när servern går att nå igen.

**Schema**
- Lägg in dagens och morgondagens arbetstider, eller planera vecka för vecka: kopiera föregående vecka, fyll mån–fre på en gång och markera lediga dagar.
- Spara dina vanliga pass som snabbval.
- Lägg in ledighet för en dag eller en period: betald ledighet, semester, sjuk/VAB eller obetald ledighet.
- Svenska helgdagar markeras automatiskt och ger ingen minustid. Du väljer om julafton, nyårsafton och midsommarafton är vanliga dagar, halvdagar eller lediga.

**Översikt och rapporter**
- Schemalagd tid, godkänd arbetstid, ledighet, saldo och kvarvarande övertid per vecka och månad, bredvid det schema som gällde varje dag.
- På breda skärmar finns en översikt med grafer per vecka, månad och år. Den uppdateras direkt när du stämplar i telefonen.
- Ladda ner en månad som CSV-fil som öppnas i Excel, eller kopiera den och klistra in i ett kalkylblad.

**Utseende och tillgänglighet**
- Ljust och mörkt läge följer enhetens inställning.
- Enkel vy för den som ser dåligt: svartvitt med stor text och stora knappar, där du kan tala in dagens arbetstid.

**Användare och roller**
- Det finns inga användarkonton eller roller. Ett lösenord skyddar en persons tidrapport. Kör en installation per person, var och en med sin egen datavolym.

## Installera

Du behöver Docker med Compose. Imagen byggs för `linux/amd64` och `linux/arm64`.

Klistra in [docker-compose.yml](docker-compose.yml) som en stack, till exempel i Portainer, och sätt miljövariabeln `KLOCKRENT_PASSWORD`. Eller i en terminal, i samma mapp som filen:

```sh
echo "KLOCKRENT_PASSWORD='ditt-eget-lösenord'" > .env
docker compose up -d
```

Öppna sedan `http://din-server:8080` i telefonen och logga in. Välj "Lägg till på hemskärmen" i webbläsaren så öppnas Klockrent som en app.

Vill du bygga imagen själv: klona repot, skapa `.env`-filen och kör:

```sh
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

Uppdatera en installation som använder den publicerade imagen:

```sh
docker compose pull
docker compose up -d
```

## Miljövariabler

| Variabel | Betydelse | Förval |
| --- | --- | --- |
| `KLOCKRENT_PASSWORD` | Lösenordet till appen, minst 8 tecken. Byter du det loggas alla enheter ut. | krävs |
| `KLOCKRENT_RAST` | Rast i minuter som föreslås för en ny dag. | `60` |
| `PORT` | Porten servern lyssnar på. | `8080` |
| `DATA_DIR` | Mappen för SQLite-databasen. | `./data` (`/data` i Docker) |

[docker-compose.yml](docker-compose.yml) skickar vidare de två första. I Docker ändrar du den publicerade porten på raden `ports` och lämnar `PORT` som den är.

## Använda den utanför hemmet

Lägg den bakom en omvänd proxy med https, till exempel Caddy, Traefik eller Nginx Proxy Manager, eller använd VPN. Över vanlig http skickas lösenordet i klartext, och röstinmatning, kopiering av rapporten och start av appen utan täckning fungerar inte.

Proxyn ska skicka `X-Forwarded-Proto` och Klockrent behöver en egen adress, som `klockrent.example.com`, inte en undermapp. Exempel för nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Efter 10 misslyckade inloggningar från samma adress spärras inloggningen i 15 minuter. Bakom en omvänd proxy delar alla besökare proxyns adress, och därmed spärren.

## Säkerhetskopiera

Allt ligger i volymen `klockrent-data`. Stoppa containern innan du kopierar den:

```sh
docker compose stop
docker compose cp klockrent:/data ./klockrent-kopia
docker compose start
```

## Enkel vy

Tryck på "Enkel vy / Högkontrast" på Idag, i översikten eller på inloggningssidan, eller lägg till `#enkel` efter adressen. Appen öppnas sedan i samma vy tills du väljer "Tillbaka till vanliga vyn". Du kan byta mellan svart och vit bakgrund.

Tryck på "Tala in tid" och säg till exempel "börjar halv åtta, slutar fyra, rast 30 minuter". Kontrollera tiderna och tryck på Spara. De sparas som dagens inlagda arbetstid, precis som när du skriver in den. Dina stämplingar ändras inte.

Röstinmatningen kräver https och en webbläsare med stöd för den, till exempel Chrome eller Safari. Klockrent tolkar texten i webbläsaren, men webbläsaren kan skicka ljudet till sin egen taltjänst för att göra om det till text. Utan röststöd skriver du tiden i stora fält.

## Så räknas tiden

| Läge | Vad som händer |
| --- | --- |
| Du stämplar in före starttid | Du väljer plustid eller "räknas inte". Utan val räknas tiden från starttiden |
| Du kommer sent eller går tidigare | Mellanskillnaden blir minustid och kvittas mot plustiden i saldot. Ingen avrundning |
| Du stämplar ut efter sluttid | Du väljer plustid eller "räknas inte" |
| Dagen har ledighet | Ledigheten fyller ut det som saknas mot schemat, hela eller delar av dagen. Den ger aldrig minustid |
| Dagen är en röd dag | Schemat räknas som uppfyllt, så dagen ger ingen minustid och all stämplad tid inom schemat blir plustid. Du kan ändra en enskild dag till vanlig arbetsdag eller halvdag |
| Dagen är en halvdag | Halva schemat räknas som ledigt. Arbete utöver den andra halvan blir plustid |
| Saldo | Plustid minus minustid. Det som är kvar över noll är kvarvarande övertid |
| Schemalagd dag utan stämpling | Visas som "inte stämplat än" och påverkar inte saldot |
| Rasten är inte ifylld | Dagens inlagda rast dras av och dagen markeras |
| Sluttiden är före starttiden | Passet slutar dagen efter |

Tiderna tas från klockan i den enhet du använder.

## Teknik

- Node.js-server med bara inbyggda moduler, inga npm-beroenden
- SQLite via `node:sqlite`
- Ren HTML, CSS och JavaScript, utan ramverk och utan byggsteg
- Installerbar webbapp med service worker; direktuppdatering via server-sent events
- Docker-image på `node:26-alpine` som körs utan root, med hälsokontroll på `/healthz`

## Utveckla

Kräver Node 24.2 eller senare och inga paket.

```sh
KLOCKRENT_PASSWORD=utveckling npm start
npm test
```

Tidsräkningen och helgdagarna finns i [public/calc.js](public/calc.js) och tolkningen av talade tider i [public/tal.js](public/tal.js).

GitHub Actions kör testerna på pull requests och vid push till `main`. Docker-imagen publiceras när du pushar en versionstagg, till exempel `v1.2.0`, eller startar arbetsflödet manuellt från `main`.

## Licens

[MIT](LICENSE). Typsnitten Inter och Space Grotesk har [egna licenser](public/fonts).
