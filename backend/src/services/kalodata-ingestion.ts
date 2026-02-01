/**
 * Serviço de Ingestão Específico para Kalodata
 * 
 * Processa dados do Kalodata convertendo strings formatadas
 * em valores numéricos e armazenando no banco de dados
 */

import {
  createOrUpdateProduct,
  addProductSnapshot,
  getProductByExternalId,
} from "../db/index";
import {
  validateAndNormalizeProduct,
  parsePrice,
  parseRevenue,
  parseRate,
  type KalodataProduct,
} from "../validators/kalodata";
import type { InsertProduct } from "../db/schema";


/**
 * Interface para resultado de ingestão
 */
export interface IngestionResult {
  // Estatísticas
  totalProcessed: number;
  successCount: number;
  failureCount: number;
  
  // Detalhes
  createdCount: number;
  updatedCount: number;
  
  // Erros
  errors: Array<{
    index: number;
    productId?: string;
    error: string;
  }>;
  
  // Metadados
  processingTimeMs: number;
  timestamp: Date;
}

/**
 * Converte um produto do Kalodata para o formato de inserção no banco
 * 
 * Realiza todas as conversões necessárias:
 * - Preços de strings para centavos
 * - Receita de strings para centavos
 * - Taxas de strings para números
 * - Ratings de 0-5 para 0-500
 * - Flags de 0/1 para boolean
 * 
 * @param product - Produto normalizado do Kalodata
 * @returns Dados prontos para inserção no banco
 */
function convertToInsertProduct(product: KalodataProduct): InsertProduct {
  const currentPrice = parsePrice(product.unit_price);
  const minPrice = product.min_real_price
    ? parsePrice(product.min_real_price)
    : undefined;
  const maxPrice = product.max_real_price
    ? parsePrice(product.max_real_price)
    : undefined;

  const revenue = parseRevenue(product.revenue);
  const rating = Math.round(product.product_rating * 100);

  const commissionRate = parseRate(product.commission_rate);
  const revenueGroupingRate = parseRate(product.revenue_grouping_rate);

  const categoryName = `Cat${product.pri_cate_id}`;

  const isFullService = product.is_full_service === 1;
  const isTokopedia = product.is_tokopedia === 1;
  const isOverseas = product.is_overseas === 1;

  const avgDailyRevenue =
    product.revenue_trend.length > 0
      ? product.revenue_trend.reduce((a, b) => a + b, 0) /
        product.revenue_trend.length
      : 0;

  const avgDailySales = Number(product.sale) / 30 || 0;

  return {
    // IDs
    externalId: String(product.id),

    // Informações básicas
    title: product.product_title,
    category: categoryName,

    // Preços
    currentPrice: currentPrice ?? 0, 
    originalPrice: minPrice ?? 0,
    currency: "BRL",

    // URLs
    productUrl: "",

    // Loja
    shopName: "TikTok Shop",

    // Vendas
    totalSold: Math.round(Number(product.sale) || 0),
    monthlyVolume: Math.round(avgDailySales * 30),
    weeklyVolume: Math.round(avgDailySales * 7),

    // Avaliações
    rating,

    // Scores (worker)
    trendScore: 0,
    opportunityScore: 0,
    competitionScore: 0,

    // Flags (worker)
    isHot: false,
    isOpportunity: false,
    isSaturated: false,
    isNewProduct: false,

    // Dados brutos
    rawData: JSON.stringify({
      kalodata: {
        gmv_A: product.gmv_A,
        gmv_B: product.gmv_B,
        creator_num: product.creator_num,
        creator_conversion_ratio: product.creator_conversion_ratio,
        commission_rate: commissionRate,
        revenue_grouping_rate: revenueGroupingRate,
        launch_date: product.launch_date,
        delivery_type: product.delivery_type,
        is_full_service: isFullService,
        is_tokopedia: isTokopedia,
        is_overseas: isOverseas,
        pri_cate_id: product.pri_cate_id,
        sec_cate_id: product.sec_cate_id,
        ter_cate_id: product.ter_cate_id,
        revenue_trend: product.revenue_trend,
        avg_daily_revenue: avgDailyRevenue,
      },
    }),

    metadata: JSON.stringify({
      source: "kalodata",
      ingestedAt: new Date().toISOString(),
      minPrice,
      maxPrice,
      revenue,
    }),
  };
}



/**
 * Processa um lote de produtos do Kalodata
 * 
 * Valida, normaliza e insere cada produto no banco de dados
 * Também registra um snapshot para histórico
 * 
 * @param products - Array de produtos brutos do Kalodata
 * @param batchId - ID do lote (opcional, para rastreamento)
 * @returns Resultado da ingestão
 */
export async function processBatch(
  products: any[],
  batchId?: string
): Promise<IngestionResult> {
  const startTime = Date.now();
  const errors: IngestionResult["errors"] = [];
  
  let successCount = 0;
  let failureCount = 0;
  let createdCount = 0;
  let updatedCount = 0;

  console.log(
    `[Kalodata Ingestion] Iniciando ingestão de ${products.length} produtos (Batch: ${batchId || "N/A"})`
  );

  // Processa cada produto
  for (let i = 0; i < products.length; i++) {
    const rawProduct = products[i];

    try {
      // Normaliza o produto
      const normalized = validateAndNormalizeProduct(rawProduct);

      // Converte para formato de inserção
      const insertData = convertToInsertProduct(normalized);

      // Verifica se produto já existe
      const existing = await getProductByExternalId(normalized.id);

      // Insere ou atualiza no banco
      const productId = await createOrUpdateProduct(insertData);

      // Registra snapshot para histórico
      // Usa dados do primeiro dia do revenue_trend como referência
      // const firstDayRevenue = normalized.revenue_trend[0] || 0;
      // const 'estimatedDailySales = normalized.sale / 30;'

      await addProductSnapshot(productId, {
        price: insertData.currentPrice,
        totalSold: insertData.totalSold || 0,
        monthlyVolume: insertData.monthlyVolume,
        weeklyVolume: insertData.weeklyVolume,
        rating: insertData.rating,
        ratingCount: insertData.ratingCount,
        stock: undefined, // Kalodata não fornece estoque
      });

      // Atualiza contadores
      if (existing) {
        updatedCount++;
      } else {
        createdCount++;
      }
      successCount++;

      // Log a cada 100 produtos
      if ((i + 1) % 100 === 0) {
        console.log(
          `[Kalodata Ingestion] Processados ${i + 1}/${products.length} produtos`
        );
      }
    } catch (error) {
      failureCount++;
      const errorMsg =
        error instanceof Error ? error.message : String(error);
      
      errors.push({
        index: i,
        productId: rawProduct?.id,
        error: errorMsg,
      });

      console.error(
        `[Kalodata Ingestion] Erro ao processar produto ${i}: ${errorMsg}`
      );
    }
  }

  const processingTimeMs = Date.now() - startTime;

  const result: IngestionResult = {
    totalProcessed: products.length,
    successCount,
    failureCount,
    createdCount,
    updatedCount,
    errors,
    processingTimeMs,
    timestamp: new Date(),
  };

  console.log(
    `[Kalodata Ingestion] Ingestão concluída: ${successCount} sucesso, ${failureCount} falhas em ${processingTimeMs}ms`
  );
  console.log(
    `[Kalodata Ingestion] Criados: ${createdCount}, Atualizados: ${updatedCount}`
  );

  return result;
}

/**
 * Processa um arquivo JSON completo do Kalodata
 * 
 * Extrai o array de produtos da resposta da API
 * 
 * @param jsonData - String JSON com resposta da API do Kalodata
 * @param batchId - ID do lote
 * @returns Resultado da ingestão
 */
export async function processJsonFile(
  jsonData: string,
  batchId?: string
): Promise<IngestionResult> {
  try {
    // Parse do JSON
    const data = JSON.parse(jsonData);

    // Extrai array de produtos
    // Kalodata retorna em data.data
    let products: any[] = [];

    if (data.data && Array.isArray(data.data)) {
      products = data.data;
    } else if (Array.isArray(data)) {
      products = data;
    } else {
      throw new Error("Formato JSON não reconhecido. Esperado: {data: [...]");
    }

    console.log(
      `[Kalodata Ingestion] Extraído ${products.length} produtos do JSON`
    );

    // Processa o lote
    return await processBatch(products, batchId);
  } catch (error) {
    console.error("[Kalodata Ingestion] Erro ao processar arquivo JSON:", error);
    
    const errorMsg =
      error instanceof Error ? error.message : String(error);

    return {
      totalProcessed: 0,
      successCount: 0,
      failureCount: 0,
      createdCount: 0,
      updatedCount: 0,
      errors: [
        {
          index: 0,
          error: `Erro ao fazer parse do JSON: ${errorMsg}`,
        },
      ],
      processingTimeMs: 0,
      timestamp: new Date(),
    };
  }
}

/**
 * Valida dados do Kalodata antes da ingestão sem inserir no banco
 * 
 * Útil para verificar qualidade dos dados antes de processar
 * 
 * @param products - Array de produtos a validar
 * @returns Resultado da validação
 */
export async function validateBatch(products: any[]) {
  const errors: Array<{
    index: number;
    productId?: string;
    error: string;
  }> = [];

  let validCount = 0;
  let invalidCount = 0;

  console.log(`[Kalodata Ingestion] Validando ${products.length} produtos`);

  for (let i = 0; i < products.length; i++) {
    try {
      validateAndNormalizeProduct(products[i]);
      validCount++;
    } catch (error) {
      invalidCount++;
      const errorMsg =
        error instanceof Error ? error.message : String(error);
      
      errors.push({
        index: i,
        productId: products[i]?.id,
        error: errorMsg,
      });
    }
  }

  console.log(
    `[Kalodata Ingestion] Validação concluída: ${validCount} válidos, ${invalidCount} inválidos`
  );

  return {
    totalValidated: products.length,
    validCount,
    invalidCount,
    errors,
  };
}
