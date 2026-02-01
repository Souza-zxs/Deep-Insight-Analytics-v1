/**
 * Router tRPC para Produtos
 * 
 * Define os endpoints para:
 * - Ingestão de dados do Kalodata
 * - Consulta de produtos com filtros
 * - Obtenção de análises
 * - Histórico de preços
 */

import { z } from "zod";
import { publicProcedure, router } from "../trpc";
import {
  listProducts,
  getProductById,
  getProductHistory,
  getProductAnalytics,
  getAllProducts,
} from "../db";
import { processJsonFile, validateBatch } from "../services/kalodata-ingestion";
import { analyzeProduct } from "../services/analyzer";

/**
 * Router de produtos
 * 
 * Agrupa todos os endpoints relacionados a produtos
 */
export const productsRouter = router({
  /**
   * Endpoint: products.ingest
   * 
   * Ingere dados do Kalodata em lote
   * 
   * Aceita JSON bruto do Kalodata e processa automaticamente
   * Cria/atualiza produtos e registra snapshots
   * 
   * Exemplo de uso:
   * ```typescript
   * const result = await trpc.products.ingest.mutate({
   *   jsonData: '{"success":true,"data":[...]}',
   *   batchId: "batch-001"
   * });
   * ```
   */
  ingest: publicProcedure
    .input(
      z.object({
        // JSON bruto do Kalodata
        jsonData: z.string().describe("JSON bruto da resposta do Kalodata"),
        // ID do lote para rastreamento
        batchId: z.string().optional().describe("ID do lote"),
      })
    )
    .mutation(async ({ input }) => {
      try {
        console.log("[API] Iniciando ingestão de dados");

        // Processa o JSON
        const result = await processJsonFile(input.jsonData, input.batchId);

        // Log do resultado
        console.log(
          `[API] Ingestão concluída: ${result.successCount} sucesso, ${result.failureCount} falhas`
        );

        return {
          success: result.failureCount === 0,
          data: result,
        };
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : String(error);
        console.error("[API] Erro na ingestão:", errorMsg);

        return {
          success: false,
          error: errorMsg,
        };
      }
    }),

  /**
   * Endpoint: products.validate
   * 
   * Valida dados do Kalodata sem inserir no banco
   * 
   * Útil para verificar qualidade dos dados antes de processar
   * 
   * Exemplo de uso:
   * ```typescript
   * const result = await trpc.products.validate.mutate({
   *   products: [...]
   * });
   * ```
   */
  validate: publicProcedure
    .input(
      z.object({
        // Array de produtos a validar
        products: z.array(z.record(z.string().describe("Chave do produto"), z.any()).describe("Array de produtos a validar")),
      })
    )
    .mutation(async ({ input }) => {
      try {
        console.log("[API] Validando produtos");

        // Valida o lote
        const result = await validateBatch(input.products);

        console.log(
          `[API] Validação concluída: ${result.validCount} válidos, ${result.invalidCount} inválidos`
        );

        return {
          success: result.invalidCount === 0,
          data: result,
        };
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : String(error);
        console.error("[API] Erro na validação:", errorMsg);

        return {
          success: false,
          error: errorMsg,
        };
      }
    }),

  /**
   * Endpoint: products.list
   * 
   * Lista produtos com filtros avançados
   * 
   * Filtros disponíveis:
   * - category: Filtrar por categoria
   * - minPrice/maxPrice: Faixa de preço em centavos
   * - minRating: Rating mínimo (0-500)
   * - isHot: Apenas produtos em tendência
   * - isOpportunity: Apenas oportunidades
   * - search: Buscar por título
   * - limit/offset: Paginação
   * - sortBy: Campo para ordenação
   * - sortOrder: Ordem (asc/desc)
   * 
   * Exemplo de uso:
   * ```typescript
   * const products = await trpc.products.list.query({
   *   isHot: true,
   *   minPrice: 1000,
   *   maxPrice: 50000,
   *   limit: 50,
   *   sortBy: "trendScore",
   *   sortOrder: "desc"
   * });
   * ```
   */
  list: publicProcedure
    .input(
      z.object({
        // Filtros
        category: z.string().optional(),
        minPrice: z.number().nonnegative().optional(),
        maxPrice: z.number().nonnegative().optional(),
        minRating: z.number().min(0).max(500).optional(),
        isHot: z.boolean().optional(),
        isOpportunity: z.boolean().optional(),
        search: z.string().optional(),
        
        // Paginação
        limit: z.number().positive().max(1000).default(50),
        offset: z.number().nonnegative().default(0),
        
        // Ordenação
        sortBy: z.enum(["trendScore", "opportunityScore", "price", "sales", "rating"])
          .default("trendScore"),
        sortOrder: z.enum(["asc", "desc"]).default("desc"),
      })
    )
    .query(async ({ input }) => {
      try {
        console.log("[API] Listando produtos com filtros");

        // Lista produtos
        const products = await listProducts(input);

        console.log(`[API] Retornados ${products.length} produtos`);

        return {
          success: true,
          data: products,
          count: products.length,
        };
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : String(error);
        console.error("[API] Erro ao listar produtos:", errorMsg);

        return {
          success: false,
          error: errorMsg,
          data: [],
        };
      }
    }),

  /**
   * Endpoint: products.detail
   * 
   * Obtém detalhes completos de um produto
   * 
   * Retorna:
   * - Dados do produto
   * - Análise completa
   * - Histórico de preços
   * 
   * Exemplo de uso:
   * ```typescript
   * const product = await trpc.products.detail.query({
   *   id: "uuid-123"
   * });
   * ```
   */
  detail: publicProcedure
    .input(
      z.object({
        // ID do produto no banco
        id: z.string().describe("ID do produto"),
      })
    )
    .query(async ({ input }) => {
      try {
        console.log(`[API] Obtendo detalhes do produto: ${input.id}`);

        // Obtém produto
        const product = await getProductById(input.id);

        if (!product) {
          return {
            success: false,
            error: "Produto não encontrado",
            data: null,
          };
        }

        // Obtém análise
        const analysis = await getProductAnalytics(input.id);

        // Obtém histórico
        const history = await getProductHistory(input.id, 30);

        console.log(`[API] Detalhes obtidos para: ${product.title}`);

        return {
          success: true,
          data: {
            product,
            analysis,
            history,
          },
        };
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : String(error);
        console.error("[API] Erro ao obter detalhes:", errorMsg);

        return {
          success: false,
          error: errorMsg,
          data: null,
        };
      }
    }),

  /**
   * Endpoint: products.history
   * 
   * Obtém histórico de preços de um produto
   * 
   * Retorna array com snapshots históricos
   * Útil para gráficos de evolução
   * 
   * Exemplo de uso:
   * ```typescript
   * const history = await trpc.products.history.query({
   *   id: "uuid-123",
   *   days: 30
   * });
   * ```
   */
  history: publicProcedure
    .input(
      z.object({
        // ID do produto
        id: z.string().describe("ID do produto"),
        // Número de dias de histórico
        days: z.number().positive().default(30).describe("Dias de histórico"),
      })
    )
    .query(async ({ input }) => {
      try {
        console.log(
          `[API] Obtendo histórico de ${input.days} dias para produto: ${input.id}`
        );

        // Obtém histórico
        const history = await getProductHistory(input.id, input.days);

        console.log(`[API] Retornados ${history.length} snapshots`);

        return {
          success: true,
          data: history,
          count: history.length,
        };
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : String(error);
        console.error("[API] Erro ao obter histórico:", errorMsg);

        return {
          success: false,
          error: errorMsg,
          data: [],
        };
      }
    }),

  /**
   * Endpoint: products.analyze
   * 
   * Executa análise completa de um produto
   * 
   * Calcula:
   * - Trend Score
   * - Opportunity Score
   * - Competition Score
   * - Análise de Riscos
   * - Recomendações
   * 
   * Exemplo de uso:
   * ```typescript
   * const analysis = await trpc.products.analyze.query({
   *   id: "uuid-123"
   * });
   * ```
   */
  analyze: publicProcedure
    .input(
      z.object({
        // ID do produto
        id: z.string().describe("ID do produto"),
      })
    )
    .query(async ({ input }) => {
      try {
        console.log(`[API] Analisando produto: ${input.id}`);

        // Obtém produto
        const product = await getProductById(input.id);

        if (!product) {
          return {
            success: false,
            error: "Produto não encontrado",
            data: null,
          };
        }

        // Obtém todos os produtos para análise de competição
        const allProducts = await getAllProducts(1000);

        // Executa análise
        const analysis = await analyzeProduct(
          input.id,
          {
            ...product,
            category: product.category ?? "",
            rating: product.rating === null ? undefined : product.rating,
            ratingCount: product.ratingCount === null ? undefined : product.ratingCount,
            stock: product.stock === null ? undefined : product.stock,
            isOutOfStock: product.isOutOfStock === null ? undefined : product.isOutOfStock,
          },
          allProducts.map(p => ({
            ...p,
            category: p.category ?? "",
            rating: p.rating === null ? undefined : p.rating,
            ratingCount: p.ratingCount === null ? undefined : p.ratingCount,
            stock: p.stock === null ? undefined : p.stock,
            isOutOfStock: p.isOutOfStock === null ? undefined : p.isOutOfStock,
          }))
        );

        console.log(`[API] Análise concluída para: ${product.title}`);

        return {
          success: true,
          data: analysis,
        };
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : String(error);
        console.error("[API] Erro ao analisar:", errorMsg);

        return {
          success: false,
          error: errorMsg,
          data: null,
        };
      }
    }),

  /**
   * Endpoint: products.stats
   * 
   * Obtém estatísticas gerais dos produtos
   * 
   * Retorna:
   * - Total de produtos
   * - Produtos em tendência
   * - Oportunidades
   * - Preço médio
   * - Rating médio
   * 
   * Exemplo de uso:
   * ```typescript
   * const stats = await trpc.products.stats.query();
   * ```
   */
  stats: publicProcedure.query(async () => {
    try {
      console.log("[API] Calculando estatísticas");

      // Obtém todos os produtos
      const allProducts = await getAllProducts(10000);

      // Calcula estatísticas
      const totalProducts = allProducts.length;
      const hotProducts = allProducts.filter((p) => p.isHot).length;
      const opportunityProducts = allProducts.filter((p) => p.isOpportunity).length;

      const avgPrice =
        allProducts.length > 0
          ? allProducts.reduce((sum, p) => sum + p.currentPrice, 0) / allProducts.length
          : 0;

      const avgRating =
        allProducts.length > 0
          ? allProducts.reduce((sum, p) => sum + (p.rating || 0), 0) / allProducts.length
          : 0;

      const avgTrendScore =
        allProducts.length > 0
          ? allProducts.reduce((sum, p) => sum + p.trendScore, 0) / allProducts.length
          : 0;

      const avgOpportunityScore =
        allProducts.length > 0
          ? allProducts.reduce((sum, p) => sum + p.opportunityScore, 0) / allProducts.length
          : 0;

      console.log("[API] Estatísticas calculadas");

      return {
        success: true,
        data: {
          totalProducts,
          hotProducts,
          opportunityProducts,
          avgPrice: Math.round(avgPrice),
          avgRating: Math.round(avgRating),
          avgTrendScore: Math.round(avgTrendScore),
          avgOpportunityScore: Math.round(avgOpportunityScore),
        },
      };
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : String(error);
      console.error("[API] Erro ao calcular estatísticas:", errorMsg);

      return {
        success: false,
        error: errorMsg,
        data: null,
      };
    }
  }),
});
