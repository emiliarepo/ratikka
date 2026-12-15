# Eastern metro announcements

Announcements and street voices are AI-generated. Kuulutukset ja kohtaamisten puhe on tuotettu tekoälyllä. Utropen och rösterna är AI-genererade.

© [HSL](https://www.hsl.fi/hsl/avoin-data) 2026-12-12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Station names adapted for speech. Speech generated locally with Supertone Supertonic 3, stock F2 in Finnish then Swedish. See the [notice, licence and offline commands](../../docs/announcements.md).

All three builds preserve all 181 previous announcements and 17 encounter recordings byte for byte. Start each offline build from the reviewed five-station manifest and matching clips. Use the refreshed tram paths with SHA-256 `baa222724f6d58a02ee1d2a4e0e3bda9d93386326e0b9c02fc81d395195f01c2`. Select the corresponding metro file for both generation and the decoder test.

| Added at | Station ID | Finnish / Swedish | HSL stop ID and platform code | MP3 SHA-256 |
| --- | --- | --- | --- | --- |
| Six stations | 1000106 | Sörnäinen / Sörnäs | 1121602 H0024, 1121601 H0025 | `9f0fc265fc28df7478fc10848d5f6188a67f8fb94e24f22c3495c5047da7b21a` |
| Seven stations | 1000107 | Kalasatama / Fiskehamnen | 1100602 H0026, 1100601 H0027 | `3a4e83db01a2e38657bdb2a0eb060d7fb3a325b7a05ae1cd4f2671ceb96d7687` |
| Eight stations | 1000108 | Kulosaari / Brändö | 1420602 H0028, 1420601 H0029 | `bde4f16c06a40f5cfd417a9269d7fa685d7b95d4a306edcb2fcf0f404ee6146e` |

The lower platform code names each MP3. The six-station index covers 375 platforms with 182 announcements. Seven stations use the same Sörnäinen recording and cover 377 platforms with 183 announcements. At eight stations the inventory covers 379 codes with 184 announcements. All packs include the 17 encounter lines. Before release, match the selected inventory to the client’s station lookup and review the [installation hashes](../../docs/voices.md#install-the-reviewed-speech-locally).
