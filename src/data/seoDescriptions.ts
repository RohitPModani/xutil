import type { SEODescriptionContent } from './seo/types';
import { encodeSeo } from './seo/encode';
import { dataSeo } from './seo/data';
import { unitsSeo } from './seo/units';
import { textSeo } from './seo/text';
import { funSeo } from './seo/fun';
import { imageSeo } from './seo/image';
import { codeSeo } from './seo/code';
import { jsonSeo } from './seo/json';
import { devSeo } from './seo/dev';
import { calcSeo } from './seo/calc';
import { formatSeo } from './seo/format';
import { referenceSeo } from './seo/reference';
import { cryptoSeo } from './seo/crypto';
import { codegenSeo } from './seo/codegen';
import { schemaSeo } from './seo/schema';
import { textopsSeo } from './seo/textops';
import { keysSeo } from './seo/keys';
import { lookupSeo } from './seo/lookup';
import { mediaSeo } from './seo/media';
import { calculatorsSeo } from './seo/calculators';
import { webmasterSeo } from './seo/webmaster';
import { convertSeo } from './seo/convert';
import { requested1Seo } from './seo/requested1';
import { requested3Seo } from './seo/requested3';
import { requested2Seo } from './seo/requested2';
import { communitySeo } from './seo/community';
import { dataToolsSeo } from './seo/dataTools';
import { pdfPagesSeo } from './seo/pdfPages';
import { devGeneratorsSeo } from './seo/devGenerators';
import { inspectorsSeo } from './seo/inspectors';

export type { SEODescriptionContent, FAQ } from './seo/types';

/** Keyed by each tool's registry `seo` field. One file per category. */
const seoDescriptions: Record<string, SEODescriptionContent> = {
  ...encodeSeo,
  ...dataSeo,
  ...unitsSeo,
  ...textSeo,
  ...funSeo,
  ...imageSeo,
  ...codeSeo,
  ...jsonSeo,
  ...devSeo,
  ...calcSeo,
  ...formatSeo,
  ...referenceSeo,
  ...cryptoSeo,
  ...codegenSeo,
  ...schemaSeo,
  ...textopsSeo,
  ...keysSeo,
  ...lookupSeo,
  ...mediaSeo,
  ...calculatorsSeo,
  ...webmasterSeo,
  ...convertSeo,
  ...requested1Seo,
  ...requested3Seo,
  ...requested2Seo,
  ...communitySeo,
  ...dataToolsSeo,
  ...pdfPagesSeo,
  ...devGeneratorsSeo,
  ...inspectorsSeo,
};

export default seoDescriptions;
