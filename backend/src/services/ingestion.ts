/**
 * Serviço de Ingestão de Dados
 * 
 * Responsável por receber, validar e processar dados do Kalodata
 * Converte dados brutos em estrutura normalizada do banco de dados
 * 
 * Fluxo:
 * 1. Recebe JSON bruto do Kalodata
 * 2. Valida estrutura com Zod
 * 3. Normaliza dados
 * 4. Cria/atualiza produtos no banco
 * 5. Registra snapshots para histórico
 * 6. Retorna resultado da ingestão
 */

import {
  createOrUpdateProduct,
  addProductSnapshot,
  getProductByExternalId,
} from "../db";
import {
  validateAndNormalizeProduct,
  normalizeKalodataProduct,
  type KalodataProduct,
} from "../validators";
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
 * Converte um produto normalizado para o formato de inserção no banco
 * 
 * @param product - Produto normalizado
 * @returns Dados prontos para inserção no banco
 */
function convertToInsertProduct(product: KalodataProduct): InsertProduct {
  // Normaliza preço para centavos
  let priceInCents = product.price;
  if (priceInCents > 10000) {
    // Já está em centavos
    priceInCents = Math.round(priceInCents);
  } else {
    // É decimal, converte para centavos
    priceInCents = Math.round(priceInCents * 100);
  }

  // Normaliza rating para 0-500
  let normalizedRating: number | undefined;
  if (product.rating) {
    if (product.rating > 5) {
      // Já está em 0-500
      normalizedRating = Math.round(product.rating);
    } else {
      // É 0-5, converte para 0-500
      normalizedRating = Math.round(product.rating * 100);
    }
  }

  return {
    id: product.id, // Add the required 'id' property
    externalId: product.id,
    title: product.title,
    description: product.description,
    category: product.category,
    subcategory: product.subcategory,
    imageUrl: product.imageUrl,
    imageUrls: product.images ? JSON.stringify(product.images) : undefined,
    productUrl: product.productUrl || "",
    shopName: product.shopName || "Unknown",
    shopId: product.shopId,
    currentPrice: priceInCents,
    originalPrice: product.originalPrice
      ? Math.round(product.originalPrice * 100)
      : undefined,
    currency: product.currency || "BRL",
    totalSold: product.totalSold || 0,
    monthlyVolume: product.monthlyVolume,
    weeklyVolume: product.weeklyVolume,
    rating: normalizedRating,
    ratingCount: product.ratingCount,
    shopRating: product.shopRating,
    stock: product.stock,
    isOutOfStock: product.available === false,
    rawData: JSON.stringify(product.rawData || {}),
    metadata: JSON.stringify(product.metadata || {}),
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
    `[Ingestion] Iniciando ingestão de ${products.length} produtos (Batch: ${batchId || "N/A"})`
  );

  // Processa cada produto
  for (let i = 0; i < products.length; i++) {
    const rawProduct = products[i];

    try {
      // Normaliza o produto
      const normalized = normalizeKalodataProduct(rawProduct);

      // Valida o produto
      const validated = await validateAndNormalizeProduct(normalized);

      // Converte para formato de inserção
      const insertData = convertToInsertProduct(validated);

      // Verifica se produto já existe
      const existing = await getProductByExternalId(validated.id);

      // Insere ou atualiza no banco
      const productId = await createOrUpdateProduct(insertData);

      // Registra snapshot para histórico
      await addProductSnapshot(productId, {
        price: insertData.currentPrice,
        totalSold: insertData.totalSold || 0,
        monthlyVolume: insertData.monthlyVolume,
        weeklyVolume: insertData.weeklyVolume,
        rating: insertData.rating,
        ratingCount: insertData.ratingCount,
        stock: insertData.stock,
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
          `[Ingestion] Processados ${i + 1}/${products.length} produtos`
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
        `[Ingestion] Erro ao processar produto ${i}: ${errorMsg}`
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
    `[Ingestion] Ingestão concluída: ${successCount} sucesso, ${failureCount} falhas em ${processingTimeMs}ms`
  );

  return result;
}

/**
 * Processa um arquivo JSON completo do Kalodata
 * 
 * Útil para importações em lote
 * 
 * @param jsonData - String JSON com array de produtos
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

    // Extrai array de produtos (pode estar em diferentes estruturas)
    let products: any[] = [];

    if (Array.isArray(data)) {
      // JSON é um array direto
      products = data;
    } else if (data.products && Array.isArray(data.products)) {
      // JSON tem propriedade 'products'
      products = data.products;
    } else if (data.data && Array.isArray(data.data)) {
      // JSON tem propriedade 'data'
      products = data.data;
    } else {
      throw new Error("Formato JSON não reconhecido");
    }

    // Processa o lote
    return await processBatch(products, batchId);
  } catch (error) {
    console.error("[Ingestion] Erro ao processar arquivo JSON:", error);
    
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
 * Processa um arquivo CSV do Kalodata
 * 
 * Converte CSV para JSON e processa
 * 
 * @param csvData - String com dados CSV
 * @param batchId - ID do lote
 * @returns Resultado da ingestão
 */
export async function processCsvFile(
  csvData: string,
  batchId?: string
): Promise<IngestionResult> {
  try {
    // Parse do CSV (implementação simples)
    const lines = csvData.trim().split("\n");
    
    if (lines.length < 2) {
      throw new Error("CSV vazio ou com apenas cabeçalho");
    }

    // Extrai cabeçalho
    const headers = lines[0]!.split(",").map((h) => h.trim());

    // Converte linhas em objetos
    const products: any[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i]!.split(",").map((v) => v.trim());
      const product: any = {};

      for (let j = 0; j < headers.length; j++) {
        product[headers[j]] = values[j];
      }

      products.push(product);
    }

    // Processa o lote
    return await processBatch(products, batchId);
  } catch (error) {
    console.error("[Ingestion] Erro ao processar arquivo CSV:", error);
    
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
          error: `Erro ao fazer parse do CSV: ${errorMsg}`,
        },
      ],
      processingTimeMs: 0,
      timestamp: new Date(),
    };
  }
}

/**
 * Valida dados antes da ingestão sem inserir no banco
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

  console.log(`[Ingestion] Validando ${products.length} produtos`);

  for (let i = 0; i < products.length; i++) {
    try {
      const normalized = normalizeKalodataProduct(products[i]);
      await validateAndNormalizeProduct(normalized);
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
    `[Ingestion] Validação concluída: ${validCount} válidos, ${invalidCount} inválidos`
  );

  return {
    totalValidated: products.length,
    validCount,
    invalidCount,
    errors,
  };
}
