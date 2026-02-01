/**
 * Módulo de Banco de Dados
 * 
 * Gerencia a conexão com o banco de dados MySQL/TiDB
 * Fornece funções para CRUD de produtos e análises
 * 
 * Utiliza Drizzle ORM para type-safety e queries otimizadas
 */

import { drizzle } from "drizzle-orm/mysql2";
import { eq, and, gte, lte, like, desc, asc } from "drizzle-orm";
import * as schema from "./schema";

// Variável global para armazenar a instância do banco
let _db: ReturnType<typeof drizzle> | null = null;

/**
 * Obtém a instância do banco de dados
 * Lazy-loads a conexão para permitir que ferramentas locais funcionem sem DB
 * 
 * @returns Instância do Drizzle ORM ou null se não conectado
 */
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
      console.log("[DB] Conexão estabelecida com sucesso");
    } catch (error) {
      console.error("[DB] Erro ao conectar:", error);
      _db = null;
    }
  }
  return _db;
}

/**
 * Cria ou atualiza um produto no banco de dados
 * Se o produto com o mesmo externalId já existe, atualiza os dados
 * Se não existe, cria um novo registro
 * 
 * @param data - Dados do produto a ser inserido/atualizado
 * @returns ID do produto no banco de dados
 */
export async function createOrUpdateProduct(data: schema.InsertProduct) {
  const db = await getDb();
  if (!db) throw new Error("[DB] Banco de dados não disponível");

  try {
    // Gera um UUID para o produto
    const { nanoid } = await import("nanoid");
    const productId = nanoid();

    // Verifica se o produto já existe pelo externalId
    const existing = await db
      .select()
      .from(schema.products)
      .where(eq(schema.products.externalId, data.externalId!))
      .limit(1);

    if (existing.length > 0) {
      // Produto existe: atualiza dados principais
      const existingId = existing[0]!.id;
      
      await db
        .update(schema.products)
        .set({
          title: data.title,
          currentPrice: data.currentPrice,
          totalSold: data.totalSold,
          monthlyVolume: data.monthlyVolume,
          weeklyVolume: data.weeklyVolume,
          rating: data.rating,
          ratingCount: data.ratingCount,
          stock: data.stock,
          isOutOfStock: data.isOutOfStock,
          rawData: data.rawData,
          updatedAt: new Date(),
        })
        .where(eq(schema.products.id, existingId));

      console.log(`[DB] Produto atualizado: ${data.externalId}`);
      return existingId;
    } else {
      // Produto não existe: cria novo
      await db.insert(schema.products).values({
        ...data,
        id: productId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      console.log(`[DB] Novo produto criado: ${data.externalId}`);
      return productId;
    }
  } catch (error) {
    console.error("[DB] Erro ao criar/atualizar produto:", error);
    throw error;
  }
}

/**
 * Adiciona um snapshot de um produto ao histórico
 * Snapshots são usados para análise de tendências ao longo do tempo
 * 
 * @param productId - ID do produto no banco
 * @param data - Dados do snapshot
 */
export async function addProductSnapshot(
  productId: string,
  data: Omit<schema.InsertProductSnapshot, "id" | "productId">
) {
  const db = await getDb();
  if (!db) throw new Error("[DB] Banco de dados não disponível");

  try {
    const { nanoid } = await import("nanoid");
    const snapshotId = nanoid();

    await db.insert(schema.productSnapshots).values({
      id: snapshotId,
      productId,
      ...data,
      capturedAt: new Date(),
    });

    console.log(`[DB] Snapshot adicionado para produto: ${productId}`);
  } catch (error) {
    console.error("[DB] Erro ao adicionar snapshot:", error);
    throw error;
  }
}

/**
 * Obtém um produto pelo ID
 * 
 * @param productId - ID do produto
 * @returns Dados do produto ou undefined se não encontrado
 */
export async function getProductById(productId: string) {
  const db = await getDb();
  if (!db) return undefined;

  try {
    const result = await db
      .select()
      .from(schema.products)
      .where(eq(schema.products.id, productId))
      .limit(1);

    return result.length > 0 ? result[0] : undefined;
  } catch (error) {
    console.error("[DB] Erro ao buscar produto:", error);
    return undefined;
  }
}

/**
 * Obtém um produto pelo externalId (ID da plataforma)
 * 
 * @param externalId - ID externo do produto
 * @returns Dados do produto ou undefined
 */
export async function getProductByExternalId(externalId: string) {
  const db = await getDb();
  if (!db) return undefined;

  try {
    const result = await db
      .select()
      .from(schema.products)
      .where(eq(schema.products.externalId, externalId))
      .limit(1);

    return result.length > 0 ? result[0] : undefined;
  } catch (error) {
    console.error("[DB] Erro ao buscar produto por externalId:", error);
    return undefined;
  }
}

/**
 * Interface para filtros de busca de produtos
 */
interface ProductFilters {
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  isHot?: boolean;
  isOpportunity?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
  sortBy?: "trendScore" | "opportunityScore" | "price" | "sales" | "rating";
  sortOrder?: "asc" | "desc";
}

/**
 * Lista produtos com filtros avançados
 * 
 * @param filters - Filtros para busca
 * @returns Array de produtos que correspondem aos filtros
 */
export async function listProducts(filters: ProductFilters = {}) {
  const db = await getDb();
  if (!db) return [];

  try {
    const {
      category,
      minPrice,
      maxPrice,
      minRating,
      isHot,
      isOpportunity,
      search,
      limit = 50,
      offset = 0,
      sortBy = "trendScore",
      sortOrder = "desc",
    } = filters;

    // Constrói as condições WHERE
    const conditions: any[] = [];

    if (category) {
      conditions.push(eq(schema.products.category, category));
    }

    if (minPrice !== undefined) {
      conditions.push(gte(schema.products.currentPrice, minPrice));
    }

    if (maxPrice !== undefined) {
      conditions.push(lte(schema.products.currentPrice, maxPrice));
    }

    if (minRating !== undefined) {
      conditions.push(gte(schema.products.rating, minRating));
    }

    if (isHot !== undefined) {
      conditions.push(eq(schema.products.isHot, isHot));
    }

    if (isOpportunity !== undefined) {
      conditions.push(eq(schema.products.isOpportunity, isOpportunity));
    }

    if (search) {
      conditions.push(like(schema.products.title, `%${search}%`));
    }

    // Define a coluna de ordenação
    let orderByColumn;
    switch (sortBy) {
      case "opportunityScore":
        orderByColumn = schema.products.opportunityScore;
        break;
      case "price":
        orderByColumn = schema.products.currentPrice;
        break;
      case "sales":
        orderByColumn = schema.products.totalSold;
        break;
      case "rating":
        orderByColumn = schema.products.rating;
        break;
      case "trendScore":
      default:
        orderByColumn = schema.products.trendScore;
    }

    // Executa a query
    let query: any = db.select().from(schema.products);

    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }

    const orderFn = sortOrder === "asc" ? asc : desc;
    query = query.orderBy(orderFn(orderByColumn));

    const results = await query.limit(limit).offset(offset);

    return results;
  } catch (error) {
    console.error("[DB] Erro ao listar produtos:", error);
    return [];
  }
}

/**
 * Obtém o histórico de snapshots de um produto
 * Usado para análise de tendências
 * 
 * @param productId - ID do produto
 * @param days - Número de dias de histórico (padrão: 30)
 * @returns Array de snapshots ordenados por data
 */
export async function getProductHistory(productId: string, days: number = 30) {
  const db = await getDb();
  if (!db) return [];

  try {
    // Calcula a data limite (X dias atrás)
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const results = await db
      .select()
      .from(schema.productSnapshots)
      .where(
        and(
          eq(schema.productSnapshots.productId, productId),
          gte(schema.productSnapshots.capturedAt, cutoffDate)
        )
      )
      .orderBy(asc(schema.productSnapshots.capturedAt));

    return results;
  } catch (error) {
    console.error("[DB] Erro ao buscar histórico:", error);
    return [];
  }
}

/**
 * Atualiza a análise de um produto
 * 
 * @param productId - ID do produto
 * @param analytics - Dados da análise
 */
export async function updateProductAnalytics(
  productId: string,
  analytics: Partial<schema.InsertProductAnalytics>
) {
  const db = await getDb();
  if (!db) throw new Error("[DB] Banco de dados não disponível");

  try {
    // Verifica se análise já existe
    const existing = await db
      .select()
      .from(schema.productAnalytics)
      .where(eq(schema.productAnalytics.productId, productId))
      .limit(1);

    if (existing.length > 0) {
      // Atualiza análise existente
      await db
        .update(schema.productAnalytics)
        .set({
          ...analytics,
          updatedAt: new Date(),
        })
        .where(eq(schema.productAnalytics.productId, productId));
    } else {
      // Cria nova análise
      const { nanoid } = await import("nanoid");
      await db.insert(schema.productAnalytics).values({
        id: nanoid(),
        productId,
        ...analytics,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    console.log(`[DB] Análise atualizada para produto: ${productId}`);
  } catch (error) {
    console.error("[DB] Erro ao atualizar análise:", error);
    throw error;
  }
}

/**
 * Obtém a análise de um produto
 * 
 * @param productId - ID do produto
 * @returns Dados da análise ou undefined
 */
export async function getProductAnalytics(productId: string) {
  const db = await getDb();
  if (!db) return undefined;

  try {
    const result = await db
      .select()
      .from(schema.productAnalytics)
      .where(eq(schema.productAnalytics.productId, productId))
      .limit(1);

    return result.length > 0 ? result[0] : undefined;
  } catch (error) {
    console.error("[DB] Erro ao buscar análise:", error);
    return undefined;
  }
}

/**
 * Obtém todos os produtos para análise em batch
 * Usado pelo worker para atualizar análises
 * 
 * @param limit - Número máximo de produtos (padrão: 1000)
 * @returns Array de produtos
 */
export async function getAllProducts(limit: number = 1000) {
  const db = await getDb();
  if (!db) return [];

  try {
    const results = await db
      .select()
      .from(schema.products)
      .limit(limit);

    return results;
  } catch (error) {
    console.error("[DB] Erro ao buscar todos os produtos:", error);
    return [];
  }
}

/**
 * Atualiza flags de um produto (isHot, isOpportunity, etc)
 * 
 * @param productId - ID do produto
 * @param flags - Flags a atualizar
 */
export async function updateProductFlags(
  productId: string,
  flags: {
    isHot?: boolean;
    isOpportunity?: boolean;
    isSaturated?: boolean;
    isNewProduct?: boolean;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("[DB] Banco de dados não disponível");

  try {
    await db
      .update(schema.products)
      .set({
        ...flags,
        updatedAt: new Date(),
      })
      .where(eq(schema.products.id, productId));

    console.log(`[DB] Flags atualizadas para produto: ${productId}`);
  } catch (error) {
    console.error("[DB] Erro ao atualizar flags:", error);
    throw error;
  }
}

/**
 * Atualiza scores de um produto (trendScore, opportunityScore, etc)
 * 
 * @param productId - ID do produto
 * @param scores - Scores a atualizar
 */
export async function updateProductScores(
  productId: string,
  scores: {
    trendScore?: number;
    opportunityScore?: number;
    competitionScore?: number;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("[DB] Banco de dados não disponível");

  try {
    await db
      .update(schema.products)
      .set({
        ...scores,
        updatedAt: new Date(),
        lastAnalyzedAt: new Date(),
      })
      .where(eq(schema.products.id, productId));

    console.log(`[DB] Scores atualizados para produto: ${productId}`);
  } catch (error) {
    console.error("[DB] Erro ao atualizar scores:", error);
    throw error;
  }
}

/**
 * Conta o número total de produtos no banco
 * 
 * @returns Número de produtos
 */
export async function countProducts(): Promise<number> {
  const db = await getDb();
  if (!db) return 0;

  try {
    // Nota: Drizzle não tem count() nativo, então contamos manualmente
    const allProducts = await db.select().from(schema.products);
    return allProducts.length;
  } catch (error) {
    console.error("[DB] Erro ao contar produtos:", error);
    return 0;
  }
}
