/**
 * Worker de Análises Automáticas
 * 
 * Executa análises em batch para todos os produtos
 * Atualiza scores e flags periodicamente
 * 
 * Pode ser executado como:
 * - Job agendado (cron)
 * - Worker separado
 * - Parte do servidor principal
 */

//import { any } from "zod";
import { getAllProducts, updateProductScores, updateProductFlags, updateProductAnalytics } from "./db";
import { analyzeProduct } from "./services/analyzer";

/**
 * Interface para resultado do worker
 */
export interface WorkerResult {
  // Estatísticas
  totalProcessed: number;
  successCount: number;
  failureCount: number;
  
  // Detalhes
  hotProductsCount: number;
  opportunityProductsCount: number;
  
  // Erros
  errors: Array<{
    productId: string;
    error: string;
  }>;
  
  // Metadados
  processingTimeMs: number;
  timestamp: Date;
}

/**
 * Executa análise de todos os produtos
 * 
 * Atualiza:
 * - trendScore
 * - opportunityScore
 * - competitionScore
 * - Flags (isHot, isOpportunity, etc)
 * - Análises completas
 * 
 * @param limit - Número máximo de produtos a processar
 * @returns Resultado do processamento
 */
export async function runAnalysisWorker(limit: number = 1000): Promise<WorkerResult> {
  const startTime = Date.now();
  const errors: WorkerResult["errors"] = [];
  
  let successCount = 0;
  let failureCount = 0;
  let hotProductsCount = 0;
  let opportunityProductsCount = 0;

  console.log(`[Worker] Iniciando análise de produtos (limite: ${limit})`);

  try {
    // Obtém todos os produtos
    const products = await getAllProducts(limit);
    const totalProcessed = products.length;

    console.log(`[Worker] Analisando ${totalProcessed} produtos`);

    // Processa cada produto
    for (let i = 0; i < products.length; i++) {
      const product = products[i];

      try {
        // Executa análise completa
        const analysis = await analyzeProduct(product as any, product.rawData as any);
        // Atualiza scores
        await updateProductScores(product.id, {
          trendScore: analysis.trendScore,
          opportunityScore: analysis.opportunityScore,
          competitionScore: analysis.competitionScore,
        });

        // Atualiza flags
        await updateProductFlags(product.id, {
          isHot: analysis.trend.isTrending,
          isOpportunity: analysis.opportunity.recommendation === "BUY",
          isSaturated: analysis.opportunity.competitorCount > 20,
        });

        // Atualiza análise completa
        await updateProductAnalytics(product.id, {
         //priceChange: analysis.trend.priceChange,
          //sales : analysis.trend.salesAcceleration,
          //salesTrend: analysis.trend.isTrending ? "ACCELERATING" : "STABLE",
          //competitorCount: analysis.opportunity.competitorCount,
          //marketShare: analysis.opportunity.marketShare || undefined,
          saturationLevel: analysis.opportunity.competitorCount < 5 
            ? "LOW" 
            : analysis.opportunity.competitorCount < 20 
            ? "MEDIUM" 
            : "HIGH",
          priceOpportunity: analysis.opportunity.priceOpportunity,
          demandLevel: analysis.opportunity.demandLevel,
          recommendation: analysis.opportunity.recommendation,
          confidenceScore: analysis.confidenceScore,
          riskLevel: analysis.risk.riskLevel,
          riskFactors: analysis.risk.riskFactors,
        });

        // Atualiza contadores
        if (analysis.trend.isTrending) {
          hotProductsCount++;
        }
        if (analysis.opportunity.recommendation === "BUY") {
          opportunityProductsCount++;
        }

        successCount++;

        // Log a cada 100 produtos
        if ((i + 1) % 100 === 0) {
          console.log(`[Worker] Processados ${i + 1}/${totalProcessed} produtos`);
        }
      } catch (error) {
        failureCount++;
        const errorMsg = error instanceof Error ? error.message : String(error);
        
        errors.push({
          productId: product.id,
          error: errorMsg,
        });

        console.error(`[Worker] Erro ao analisar produto ${product.id}: ${errorMsg}`);
      }
    }

    const processingTimeMs = Date.now() - startTime;

    const result: WorkerResult = {
      totalProcessed,
      successCount,
      failureCount,
      hotProductsCount,
      opportunityProductsCount,
      errors,
      processingTimeMs,
      timestamp: new Date(),
    };

    console.log(
      `[Worker] Análise concluída: ${successCount} sucesso, ${failureCount} falhas em ${processingTimeMs}ms`
    );
    console.log(
      `[Worker] Produtos em tendência: ${hotProductsCount}, Oportunidades: ${opportunityProductsCount}`
    );

    return result;
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error("[Worker] Erro crítico:", errorMsg);

    return {
      totalProcessed: 0,
      successCount: 0,
      failureCount: 1,
      hotProductsCount: 0,
      opportunityProductsCount: 0,
      errors: [
        {
          productId: "N/A",
          error: errorMsg,
        },
      ],
      processingTimeMs: Date.now() - startTime,
      timestamp: new Date(),
    };
  }
}

/**
 * Inicia o worker em modo daemon
 * 
 * Executa análises periodicamente
 * 
 * @param intervalMs - Intervalo em milissegundos (padrão: 15 minutos)
 */
export function startWorkerDaemon(intervalMs: number = 15 * 60 * 1000) {
  console.log(`[Worker] Iniciando daemon com intervalo de ${intervalMs}ms`);

  // Executa uma vez imediatamente
  runAnalysisWorker()
    .then((result) => {
      console.log("[Worker] Primeira execução concluída:", result);
    })
    .catch((error) => {
      console.error("[Worker] Erro na primeira execução:", error);
    });

  // Configura intervalo
  setInterval(async () => {
    try {
      const result = await runAnalysisWorker();
      console.log(`[Worker] Execução agendada concluída em ${result.processingTimeMs}ms`);
    } catch (error) {
      console.error("[Worker] Erro na execução agendada:", error);
    }
  }, intervalMs);

  console.log("[Worker] Daemon iniciado");
}

/**
 * Função para executar worker uma única vez
 * 
 * Útil para testes e execução manual
 */
export async function runWorkerOnce() {
  try {
    console.log("[Worker] Executando worker uma única vez");
    const result = await runAnalysisWorker();
    console.log("[Worker] Resultado:", result);
    return result;
  } catch (error) {
    console.error("[Worker] Erro:", error);
    throw error;
  }
}

/**
 * Exemplo de uso em um arquivo separado:
 * 
 * ```typescript
 * // worker-daemon.ts
 * import { startWorkerDaemon } from "./worker";
 * 
 * // Inicia worker a cada 15 minutos
 * startWorkerDaemon(15 * 60 * 1000);
 * 
 * // Mantém o processo rodando
 * process.on("SIGTERM", () => {
 *   console.log("Worker encerrado");
 *   process.exit(0);
 * });
 * ```
 */
