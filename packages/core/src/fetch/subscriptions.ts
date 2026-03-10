import { strict as assert } from "node:assert";
import {
  getAlpha2Code,
  getSimpleAlpha2Code,
  registerLocale,
} from "i18n-iso-countries";
import enLocale from "i18n-iso-countries/langs/en.json";
import { tryCatch } from "@/utils/tryCatch.ts";

registerLocale(enLocale);

const ALPHA2_OVERRIDES: Record<string, string> = {
  "BOSNIA": "BA",
  "BRITISH VIRGIN ISLANDS": "VG",
  "CARIBBEAN NETHERLANDS": "BQ",
  "HONG KONG, CHINA": "HK",
  "LAOS": "LA",
  "REPUBLIC OF IRELAND": "IE",
  "SAINT MARTIN": "MF",
  "SINT MAARTEN": "SX",
  "TAIWAN, CHINA": "TW",
  "UNITED STATES VIRGIN ISLANDS": "VI",
  "VATICAN CITY": "VA",
};

function masterLabelToAlpha2(masterLabel: string): string | undefined {
  assert(masterLabel != null);
  assert(masterLabel.length > 0);
  if (ALPHA2_OVERRIDES[masterLabel]) return ALPHA2_OVERRIDES[masterLabel];
  const titled: string = masterLabel
    .toLowerCase()
    .replace(/\b\w/g, (char: string) => char.toUpperCase());
  assert(titled != null);
  const alpha2: string | undefined = getAlpha2Code(titled, "en") ??
    getSimpleAlpha2Code(titled, "en") ??
    undefined;
  if (alpha2 != null) assert(alpha2.length === 2);
  return alpha2;
}

const BUILD: string = "_3dD5yxnjfFz2_vNjirpf";

const failedLocales = new Set<string>();

type Country = {
  MasterLabel: string;
  COUNTRY__c: string;
  Id: string;
};

export type LocaleSubscriptionResult = {
  locale: string;
  masterLabel: string;
  alpha2: string;
  data: unknown;
};

async function getCountries(): Promise<{
  returnValue: Country[];
}> {
  const URL: string =
    `https://f1help.formula1.com/webruntime/api/apex/execute?cacheable=true&classname=%40udd%2F01pTw000003nApX&isContinuation=false&method=getCountries&namespace=&language=en-US&asGuest=true&htmlEncode=false`;

  const { data, error } = await tryCatch(fetch(URL));
  if (!data?.ok) {
    if (error) console.error(error);
    return { returnValue: [] };
  }

  const countries: {
    returnValue: Country[];
  } = (await tryCatch(data.json())).data as {
    returnValue: Country[];
  };
  return countries;
}

export async function getSubscriptionPrices(locale: string): Promise<unknown> {
  assert(locale != null);
  assert(locale.length > 0);
  const URL: string =
    `https://www.formula1.com/_next/data/${BUILD}/${locale}/subscribe-to-f1-tv.json?locale=${locale}`;

  const { data, error } = await tryCatch(fetch(URL));
  if (!data?.ok) {
    failedLocales.add(locale);
    if (error) console.error(error);
    return {};
  }
  const subscriptionPrices: unknown = (await tryCatch(data.json())).data;
  assert(subscriptionPrices != null);
  return subscriptionPrices;
}

export async function getAllSubscriptionPrices(): Promise<
  LocaleSubscriptionResult[]
> {
  const { returnValue: countries }: { returnValue: Country[] } =
    await getCountries();
  assert(countries != null);
  assert(countries.length > 0);

  const unmapped: string[] = [];

  const localeEntries: Array<{
    locale: string;
    masterLabel: string;
    alpha2: string;
  }> = countries.flatMap(
    (
      country: Country,
    ): Array<{ locale: string; masterLabel: string; alpha2: string }> => {
      assert(country.MasterLabel != null);
      const alpha2: string | undefined = masterLabelToAlpha2(
        country.MasterLabel,
      );
      if (alpha2 == null) {
        unmapped.push(country.MasterLabel);
        return [];
      }
      return [
        {
          locale: `en-${alpha2.toLowerCase()}`,
          masterLabel: country.MasterLabel,
          alpha2,
        },
      ];
    },
  );

  assert(localeEntries.length <= countries.length);

  if (unmapped.length > 0) {
    console.warn("Could not map to alpha-2, skipping:", unmapped);
  }

  const results: unknown[] = await Promise.all(
    localeEntries.map(
      (entry: {
        locale: string;
        masterLabel: string;
        alpha2: string;
      }): Promise<unknown> => getSubscriptionPrices(entry.locale),
    ),
  );
  assert(results.length === localeEntries.length);

  if (failedLocales.size > 0) {
    console.warn("Failed locales:", [...failedLocales]);
  }

  return localeEntries.map(
    (
      entry: { locale: string; masterLabel: string; alpha2: string },
      index: number,
    ): LocaleSubscriptionResult => ({
      locale: entry.locale,
      masterLabel: entry.masterLabel,
      alpha2: entry.alpha2,
      data: results[index],
    }),
  );
}

if (import.meta.main) {
  await getAllSubscriptionPrices();
}
