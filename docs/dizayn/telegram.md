# Telegram botun dizaynı

Status: iş prinsipi Ayxanındır (menyu və addım-addım input), detallar təsdiq gözləyir. Son yenilənmə: 26.12.2026.

**Bot kodu Ayxanın açıq icazəsi olmadan yazılmır.**

## 1. Prinsip

Bot menyu ilə işləyir. Hər əməliyyat bir formadır, bot hər dəfə bir sahəni soruşur. Əmr yadda saxlamaq lazım deyil.

## 2. Əsas menyu

```
[ Xərc ]        [ Gəlir ]
[ Borclar ]     [ Köçürmə ]
[ Qalıq ]       [ Hesabat ]
[ Vakansiyalar ] [ Müraciətlər ]
```

Menyu həmişə aşağıda görünür. Düymələr modul manifestindən gəlir: modul deaktivdirsə və ya userin hüququ yoxdursa, düyməsi çıxmır.

## 3. Nümunə: Xərc

```
Sən:  [ Xərc ]
Bot:  Məbləğ?
Sən:  6
Bot:  Nəyə verdin?
Sən:  taksi
Bot:  ✅ Yazıldı
      6 AZN, taksi
      26.12.2026, 14:35
      Qalıq (Nağd): 406 AZN
      [ Kartdan idi ]  [ Ləğv et ]
```

- İki sual var: məbləğ və nəyə. Cavab necə yazılıbsa, elə saxlanır.
- **Kateqoriya soruşulmur və təxmin edilmir** (Ayxanın qərarı).
- **Tarix və saat həmişə görünür**, sübut kimi. Vaxt mesajın Telegram-a göndərildiyi andır: kompüter bağlı olub mesaj sonra oxunsa da, vaxt düz qalır.
- Pul standart hesabdan (Nağd) çıxır. Kartla ödənibsə, [ Kartdan idi ].

## 4. Bütün formalar

| Düymə | Suallar |
|---|---|
| Xərc | Məbləğ → Nəyə? |
| Gəlir | Məbləğ → Haradan? |
| Köçürmə | Haradan? → Haraya? (düymə) → Məbləğ |
| Borclar → Borc aldım / verdim | Kim? → Məbləğ → Nə vaxta qədər? ([ Bilinmir ] düyməsi var) |
| Borclar → Ödəniş | Hansı borc? (düymə) → Məbləğ ([ Hamısı ] düyməsi var) |
| Müraciətlər → Yeni | Şirkət? → Vəzifə? |

Sualsız işləyənlər:

| Düymə | Nə göstərir |
|---|---|
| Qalıq | Hesablar, cəm, [ Ala bilərəm? ] → Məbləğ |
| Hesabat | Bu ayın gəliri, xərci və siyahı: tarix, saat, məbləğ, nəyə |
| Vakansiyalar | Elanlar bir-bir: [ Maraqlıdır ] [ Keç ] [ Aç ] |

## 5. Qaydalar

- Hər sualda [ İmtina ] var. Menyudan başqa düymə basılsa, yarımçıq forma bağlanır.
- Yanlış cavabda sual təkrarlanır: "Rəqəm yaz, məsələn 6 və ya 6.50". Vergül də qəbul olunur.
- Yarımçıq forma 30 dəqiqədən sonra silinir, bazaya heç nə yazılmır.
- Son addımdan sonra yazılır, ayrıca təsdiq soruşulmur: səhvdirsə, [ Ləğv et ].

## 6. Texniki

- Forma modulun manifestində təsvir olunur: sahələr, sual mətni, tip, yoxlama, çağırılan servis. Core-da bir ümumi forma mühərriki hamısını işlədir. Yeni şöbənin forması üçün bot koduna toxunulmur.
- Yarımçıq forma `core.telegram_form_state` cədvəlində qalır: `user_id, form_key, step, data jsonb, expires_at`. BE yenidən başlasa da, itmir.
- Eyni servisi vebdəki forma da çağırır.
