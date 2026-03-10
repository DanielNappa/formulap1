import { strict as assert } from "node:assert";
import pl from "nodejs-polars";
import {
  getAllSubscriptionPrices,
  type LocaleSubscriptionResult,
} from "@/fetch/subscriptions";

// ── JSON shape types ──────────────────────────────────────────────────────────

type CurrencyProperties = {
  Code: string;
  Symbol: string;
  IsoCode: string;
};

type ProductProperties = {
  "Product reference": string;
  Modelversion: string;
  Entitlement: string;
  Countrycode: string;
  Baseproduct: string;
};

type PricingPlanProperties = {
  Subscription: string;
  Renewal: string;
  Entitlement: string;
  Subscribedproduct: string;
  Freetrial: string;
  Appsource: string;
  Channel: string;
  Intropricing: string;
};

type PlanReference = {
  AppSource: string;
  ProductId: number;
  PricingPlanId: number;
  TransactionTypes: { default: string };
};

type EligiblePricingDetails = {
  Amount: number;
  AppSource: string;
  BillingCycle: string;
  CurrencyProperties: CurrencyProperties;
  Discount: number;
  DiscountedAmount: number;
  IntroPricingDiscount: number | null;
  Id: string;
  Name: string;
  PlanReference: PlanReference;
  ProductName: string;
  ProductProperties: ProductProperties;
  PricingPlanProperties: PricingPlanProperties;
  SubscriptionBillingCycleName: string;
  Weight: number;
};

type BillingCycleItem = {
  billingCycle: string;
  label: string;
  ctaLabel: string;
  eligiblePricingDetails: EligiblePricingDetails;
};

type TierItem = {
  title: string;
  shortDescription: string;
  description: string;
  entitlement: string;
  billingCycles: {
    items: BillingCycleItem[];
  };
};

type SubscribePageData = {
  pageProps: {
    data: {
      rightsGroupMetadata: {
        rightsGroupProducts: {
          products: {
            items: TierItem[];
          };
        };
      };
    };
  };
};

// ── Row type ──────────────────────────────────────────────────────────────────

type PricingRow = {
  locale: string;
  masterLabel: string;
  alpha2: string;
  alpha3: string;
  entitlement: string;
  tierTitle: string;
  billingCycle: string;
  amount: number;
  discountedAmount: number;
  discount: number;
  introPricingDiscount: number | null;
  currencyCode: string;
  currencySymbol: string;
  currencyIsoNumeric: string;
  freetrial: boolean;
  intropricing: boolean;
  weight: number;
  productId: number;
  pricingPlanId: number;
  subscriptionSlug: string;
  productReference: string;
};

// ── Extraction ────────────────────────────────────────────────────────────────

function extractRows(result: LocaleSubscriptionResult): PricingRow[] {
  assert(result != null);
  assert(result.locale != null);
  assert(result.locale.length > 0);
  assert(result.masterLabel != null);
  assert(result.alpha2 != null);
  assert(result.alpha2.length === 2);

  const page = result.data as SubscribePageData;
  assert(page != null);

  const items: TierItem[] =
    page.pageProps.data.rightsGroupMetadata.rightsGroupProducts.products.items;
  assert(items != null);

  if (items.length === 0) return [];

  const rows: PricingRow[] = [];

  for (const tier of items) {
    assert(tier != null);
    assert(tier.entitlement != null);
    assert(tier.billingCycles != null);
    assert(tier.billingCycles.items != null);

    for (const billingCycleItem of tier.billingCycles.items) {
      assert(billingCycleItem != null);

      const epd: EligiblePricingDetails =
        billingCycleItem.eligiblePricingDetails;
      assert(epd != null);
      assert(epd.CurrencyProperties != null);
      assert(epd.ProductProperties != null);
      assert(epd.PricingPlanProperties != null);
      assert(epd.PlanReference != null);

      rows.push({
        locale: result.locale,
        masterLabel: result.masterLabel,
        alpha2: result.alpha2,
        alpha3: epd.ProductProperties.Countrycode,
        entitlement: tier.entitlement,
        tierTitle: tier.title,
        billingCycle: epd.BillingCycle,
        amount: epd.Amount,
        discountedAmount: epd.DiscountedAmount,
        discount: epd.Discount,
        introPricingDiscount: epd.IntroPricingDiscount,
        currencyCode: epd.CurrencyProperties.Code,
        currencySymbol: epd.CurrencyProperties.Symbol,
        currencyIsoNumeric: epd.CurrencyProperties.IsoCode,
        freetrial: epd.PricingPlanProperties.Freetrial === "True",
        intropricing: epd.PricingPlanProperties.Intropricing === "True",
        weight: epd.Weight,
        productId: epd.PlanReference.ProductId,
        pricingPlanId: epd.PlanReference.PricingPlanId,
        subscriptionSlug: epd.PricingPlanProperties.Subscription,
        productReference: epd.ProductProperties["Product reference"],
      });
    }
  }

  assert(rows.length >= items.length);
  return rows;
}

// ── DataFrame builder ─────────────────────────────────────────────────────────

export async function buildPricingDataFrame(): Promise<pl.DataFrame> {
  const results: LocaleSubscriptionResult[] = await getAllSubscriptionPrices();
  assert(results != null);
  assert(results.length > 0);

  const allRows: PricingRow[] = results.flatMap(
    (result: LocaleSubscriptionResult): PricingRow[] => extractRows(result),
  );
  assert(allRows.length > 0);
  assert(allRows.length >= results.length);

  const frame: pl.DataFrame = pl.DataFrame({
    locale: allRows.map((row: PricingRow): string => row.locale),
    masterLabel: allRows.map((row: PricingRow): string => row.masterLabel),
    alpha2: allRows.map((row: PricingRow): string => row.alpha2),
    alpha3: allRows.map((row: PricingRow): string => row.alpha3),
    entitlement: allRows.map((row: PricingRow): string => row.entitlement),
    tierTitle: allRows.map((row: PricingRow): string => row.tierTitle),
    billingCycle: allRows.map((row: PricingRow): string => row.billingCycle),
    amount: allRows.map((row: PricingRow): number => row.amount),
    discountedAmount: allRows.map(
      (row: PricingRow): number => row.discountedAmount,
    ),
    discount: allRows.map((row: PricingRow): number => row.discount),
    introPricingDiscount: allRows.map(
      (row: PricingRow): number | null => row.introPricingDiscount,
    ),
    currencyCode: allRows.map((row: PricingRow): string => row.currencyCode),
    currencySymbol: allRows.map(
      (row: PricingRow): string => row.currencySymbol,
    ),
    currencyIsoNumeric: allRows.map(
      (row: PricingRow): string => row.currencyIsoNumeric,
    ),
    freetrial: allRows.map((row: PricingRow): boolean => row.freetrial),
    intropricing: allRows.map((row: PricingRow): boolean => row.intropricing),
    weight: allRows.map((row: PricingRow): number => row.weight),
    productId: allRows.map((row: PricingRow): number => row.productId),
    pricingPlanId: allRows.map((row: PricingRow): number => row.pricingPlanId),
    subscriptionSlug: allRows.map(
      (row: PricingRow): string => row.subscriptionSlug,
    ),
    productReference: allRows.map(
      (row: PricingRow): string => row.productReference,
    ),
  });

  assert(frame != null);
  assert(frame.height === allRows.length);
  assert(frame.width === 21);

  const typed: pl.DataFrame = frame
    .withColumn(pl.col("productId").cast(pl.Int64))
    .withColumn(pl.col("pricingPlanId").cast(pl.Int64))
    .withColumn(pl.col("weight").cast(pl.Int32));

  const productIdIndex: number = typed.columns.indexOf("productId");
  const pricingPlanIdIndex: number = typed.columns.indexOf("pricingPlanId");
  const weightIndex: number = typed.columns.indexOf("weight");
  assert(productIdIndex !== -1);
  assert(pricingPlanIdIndex !== -1);
  assert(weightIndex !== -1);
  assert(typed.dtypes[productIdIndex]!.equals(pl.Int64));
  assert(typed.dtypes[pricingPlanIdIndex]!.equals(pl.Int64));
  assert(typed.dtypes[weightIndex]!.equals(pl.Int32));

  return typed;
}

if (import.meta.main) {
  const frame: pl.DataFrame = await buildPricingDataFrame();
  pl.Config.setTblRows(-1);
  pl.Config.setTblCols(-1);
  pl.Config.setTblWidthChars(10000);
  const display: pl.DataFrame = frame
    .filter(pl.col("entitlement").neq(pl.lit("ACCESS")))
    .select(
      "masterLabel",
      "entitlement",
      "billingCycle",
      "amount",
      "introPricingDiscount",
      "currencyCode",
      "freetrial",
      "intropricing",
    );
  assert(display != null);
  assert(display.width === 8);
  console.log(display.toString());
}
