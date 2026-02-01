/**
 * Engine de Análises - Deep Insight
 * 
 * Implementa os algoritmos de análise de produtos similares ao Kalodata
 * 
 * Análises implementadas:
 * - Trend Score: Detecta produtos em tendência
 * - Opportunity Score: Identifica oportunidades de compra
 * - Competition Score: Analisa saturação de nicho
 * - Recomendações: Gera recomendações de ação
 * - Análise de Risco: Identifica riscos potenciais
 */

import { getProductHistory } from "../db/index";
// import type { Product } from "../db/schema";

/**
 * Local product interface to avoid circular type reference.
 */
export interface AnalyzerProduct {
  id: string;
  title: string;
  category: string;
  currentPrice: number;
  totalSold: number;
  rating?: number;
  ratingCount?: number;
  stock?: number;
  isOutOfStock?: boolean;
}

/**
 * Interface para resultado de análise completa
 */
export interface AnalysisResult {
  // Scores principais
  trendScore: number; // 0-100
  opportunityScore: number; // 0-100
  competitionScore: number; // 0-100
  
  // Análise de tendência
  trend: {
    salesAcceleration: number; // % de aceleração
    priceChange: number; // % de mudança de preço
    ratingTrend: "UP" | "STABLE" | "DOWN";
    isTrending: boolean;
  };
  
  // Análise de oportunidade
  opportunity: {
    priceOpportunity: "OVERPRICED" | "FAIR" | "UNDERPRICED";
    demandLevel: "LOW" | "MEDIUM" | "HIGH" | "VERY_HIGH";
    competitorCount: number;
    marketShare: number; // %
    recommendation: "BUY" | "HOLD" | "SELL" | "WATCH";
  };
  
  // Análise de risco
  risk: {
    riskLevel: "LOW" | "MEDIUM" | "HIGH";
    riskFactors: string[];
  };
  
  // Confiança da análise
  confidenceScore: number; // 0-100
}

/**
 * Calcula o Trend Score de um produto
 * 
 * Analisa a aceleração de vendas e mudanças de preço
 * para determinar se o produto está em tendência
 * 
 * Fórmula:
 * - Se aceleração > 50%: score = 50 + (aceleração / 2)
 * - Se aceleração > 20%: score = 30 + aceleração
 * - Se aceleração > 0%: score = aceleração * 2
 * 
 * @param productId - ID do produto
 * @param product - Dados do produto
 * @returns Trend score (0-100) e detalhes
 */
export async function calculateTrendScore(
  productId: string
): Promise<{
  score: number;
  salesAcceleration: number;
  priceChange: number;
  ratingTrend: "UP" | "STABLE" | "DOWN";
  isTrending: boolean;
}> {
  try {
    // Obtém histórico dos últimos 7 dias
    const history = await getProductHistory(productId, 7);

    if (history.length < 2) {
      // Sem histórico suficiente, retorna score baixo
      return {
        score: 0,
        salesAcceleration: 0,
        priceChange: 0,
        ratingTrend: "STABLE",
        isTrending: false,
      };
    }

    // Pega os registros mais antigos e mais recentes
    const oldest = history[0]!;
    const newest = history[history.length - 1]!;

    // Calcula aceleração de vendas (%)
    const salesDiff = newest.totalSold - oldest.totalSold;
    const salesAcceleration =
      oldest.totalSold > 0 ? (salesDiff / oldest.totalSold) * 100 : 0;

    // Calcula mudança de preço (%)
    const priceDiff = newest.price - oldest.price;
    const priceChange = oldest.price > 0 ? (priceDiff / oldest.price) * 100 : 0;

    // Calcula tendência de rating
    let ratingTrend: "UP" | "STABLE" | "DOWN" = "STABLE";
    if (newest.rating && oldest.rating) {
      if (newest.rating > oldest.rating + 10) {
        ratingTrend = "UP";
      } else if (newest.rating < oldest.rating - 10) {
        ratingTrend = "DOWN";
      }
    }

    // Calcula trend score baseado em aceleração
    let score = 0;
    if (salesAcceleration > 50) {
      score = Math.min(100, 50 + salesAcceleration / 2);
    } else if (salesAcceleration > 20) {
      score = Math.min(100, 30 + salesAcceleration);
    } else if (salesAcceleration > 0) {
      score = Math.min(50, salesAcceleration * 2);
    }

    // Ajusta score baseado em preço (produtos em promoção tendem a vender mais)
    if (priceChange < -10) {
      score = Math.min(100, score + 10);
    }

    // Determina se está em tendência (aceleração > 20%)
    const isTrending = salesAcceleration > 20;

    return {
      score: Math.round(score),
      salesAcceleration: Math.round(salesAcceleration * 100) / 100,
      priceChange: Math.round(priceChange * 100) / 100,
      ratingTrend,
      isTrending,
    };
  } catch (error) {
    console.error("[Analyzer] Erro ao calcular trend score:", error);
    return {
      score: 0,
      salesAcceleration: 0,
      priceChange: 0,
      ratingTrend: "STABLE",
      isTrending: false,
    };
  }
}

/**
 * Calcula o Opportunity Score de um produto
 * 
 * Identifica oportunidades de compra analisando:
 * - Preço comparado com histórico
 * - Demanda (volume de vendas)
 * - Competição
 * 
 * @param productId - ID do produto
 * @param product - Dados do produto
 * @returns Opportunity score e detalhes
 */
export async function calculateOpportunityScore(
  productId: string,
  product: AnalyzerProduct
): Promise<{
  score: number;
  priceOpportunity: "OVERPRICED" | "FAIR" | "UNDERPRICED";
  demandLevel: "LOW" | "MEDIUM" | "HIGH" | "VERY_HIGH";
  recommendation: "BUY" | "HOLD" | "SELL" | "WATCH";
}> {
  try {
    // Obtém histórico dos últimos 30 dias
    const history = await getProductHistory(productId, 30);

    if (history.length < 3) {
      // Sem histórico suficiente
      return {
        score: 0,
        priceOpportunity: "FAIR",
        demandLevel: "MEDIUM",
        recommendation: "WATCH",
      };
    }

    // Calcula preço médio dos últimos 30 dias
    const prices = history.map((h) => h.price);
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    const pricePercentile = ((product.currentPrice - avgPrice) / avgPrice) * 100;

    // Determina oportunidade de preço
    let priceOpportunity: "OVERPRICED" | "FAIR" | "UNDERPRICED";
    if (pricePercentile > 10) {
      priceOpportunity = "OVERPRICED";
    } else if (pricePercentile < -10) {
      priceOpportunity = "UNDERPRICED";
    } else {
      priceOpportunity = "FAIR";
    }

    // Calcula nível de demanda baseado em vendas
    const avgDailySales = product.totalSold / Math.max(history.length, 1);
    let demandLevel: "LOW" | "MEDIUM" | "HIGH" | "VERY_HIGH";
    if (avgDailySales > 100) {
      demandLevel = "VERY_HIGH";
    } else if (avgDailySales > 50) {
      demandLevel = "HIGH";
    } else if (avgDailySales > 10) {
      demandLevel = "MEDIUM";
    } else {
      demandLevel = "LOW";
    }

    // Calcula score de oportunidade
    let score = 0;

    // Preço baixo aumenta score
    if (priceOpportunity === "UNDERPRICED") {
      score += 40;
    } else if (priceOpportunity === "FAIR") {
      score += 20;
    }

    // Demanda alta aumenta score
    if (demandLevel === "VERY_HIGH") {
      score += 40;
    } else if (demandLevel === "HIGH") {
      score += 30;
    } else if (demandLevel === "MEDIUM") {
      score += 15;
    }

    // Rating bom aumenta score
    if (product.rating && product.rating > 400) {
      score += 20;
    }

    // Gera recomendação
    let recommendation: "BUY" | "HOLD" | "SELL" | "WATCH";
    if (
      priceOpportunity === "UNDERPRICED" &&
      demandLevel === "VERY_HIGH" &&
      product.rating &&
      product.rating > 350
    ) {
      recommendation = "BUY";
    } else if (
      priceOpportunity === "OVERPRICED" ||
      demandLevel === "LOW"
    ) {
      recommendation = "SELL";
    } else if (score > 60) {
      recommendation = "HOLD";
    } else {
      recommendation = "WATCH";
    }

    return {
      score: Math.min(100, score),
      priceOpportunity,
      demandLevel,
      recommendation,
    };
  } catch (error) {
    console.error("[Analyzer] Erro ao calcular opportunity score:", error);
    return {
      score: 0,
      priceOpportunity: "FAIR",
      demandLevel: "MEDIUM",
      recommendation: "WATCH",
    };
  }
}

/**
 * Calcula o Competition Score de um produto
 * 
 * Analisa a saturação do nicho e competição
 * 
 * @param product - Dados do produto
 * @param allProducts - Todos os produtos (para comparação)
 * @returns Competition score e detalhes
 */
export async function calculateCompetitionScore(
  product: AnalyzerProduct,
  allProducts: AnalyzerProduct[]
): Promise<{
  score: number;
  competitorCount: number;
  marketShare: number;
  saturationLevel: "LOW" | "MEDIUM" | "HIGH";
}> {
  try {
    // Encontra produtos na mesma categoria
    const competitors = allProducts.filter(
      (p) =>
        p.category === product.category &&
        p.id !== product.id
    );

    const competitorCount = competitors.length;

    // Calcula market share
    const categoryTotal = allProducts
      .filter(
        (p) =>
          p.category === product.category
      )
      .reduce((sum, p) => sum + p.totalSold, 0);

    const marketShare =
      categoryTotal > 0 ? (product.totalSold / categoryTotal) * 100 : 0;

    // Determina nível de saturação
    let saturationLevel: "LOW" | "MEDIUM" | "HIGH";
    if (competitorCount < 5) {
      saturationLevel = "LOW";
    } else if (competitorCount < 20) {
      saturationLevel = "MEDIUM";
    } else {
      saturationLevel = "HIGH";
    }

    // Calcula score (quanto menor a competição, maior o score)
    let score = 100;
    score -= Math.min(50, competitorCount * 2); // Penaliza por número de competidores
    score += Math.min(30, marketShare); // Premia por market share

    return {
      score: Math.max(0, Math.min(100, score)),
      competitorCount,
      marketShare: Math.round(marketShare * 100) / 100,
      saturationLevel,
    };
  } catch (error) {
    console.error("[Analyzer] Erro ao calcular competition score:", error);
    return {
      score: 50,
      competitorCount: 0,
      marketShare: 0,
      saturationLevel: "MEDIUM",
    };
  }
}

/**
 * Analisa riscos potenciais de um produto
 * 
 * Identifica fatores de risco que podem afetar vendas
 * 
 * @param productId - ID do produto
 * @param product - Dados do produto
 * @returns Nível de risco e fatores
 */
export async function analyzeRisks(
  productId: string,
  product: AnalyzerProduct
): Promise<{
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  riskFactors: string[];
}> {
  try {
    const riskFactors: string[] = [];

    // Risco: Estoque baixo
    if (product.stock && product.stock < 10) {
      riskFactors.push("Estoque muito baixo");
    }

    // Risco: Produto fora de estoque
    if (product.isOutOfStock) {
      riskFactors.push("Produto fora de estoque");
    }

    // Risco: Rating baixo
    if (product.rating && product.rating < 200) {
      riskFactors.push("Rating muito baixo");
    }

    // Risco: Sem avaliações
    if (!product.ratingCount || product.ratingCount === 0) {
      riskFactors.push("Sem avaliações");
    }

    // Risco: Vendas em declínio
    const history = await getProductHistory(productId, 7);
    if (history.length >= 2) {
      const oldest = history[0]!;
      const newest = history[history.length - 1]!;
      const decline = ((oldest.totalSold - newest.totalSold) / oldest.totalSold) * 100;
      if (decline > 30) {
        riskFactors.push("Vendas em declínio");
      }
    }

    // Risco: Preço muito alto
    if (product.currentPrice > 50000) {
      riskFactors.push("Preço muito alto");
    }

    // Determina nível de risco
    let riskLevel: "LOW" | "MEDIUM" | "HIGH";
    if (riskFactors.length === 0) {
      riskLevel = "LOW";
    } else if (riskFactors.length <= 2) {
      riskLevel = "MEDIUM";
    } else {
      riskLevel = "HIGH";
    }

    return {
      riskLevel,
      riskFactors,
    };
  } catch (error) {
    console.error("[Analyzer] Erro ao analisar riscos:", error);
    return {
      riskLevel: "MEDIUM",
      riskFactors: ["Erro ao analisar riscos"],
    };
  }
}

/**
 * Executa análise completa de um produto
 * 
 * Combina todas as análises em um resultado final
 * 
 * @param productId - ID do produto
 * @param product - Dados do produto
 * @param allProducts - Todos os produtos (para análise de competição)
 * @returns Resultado completo da análise
 */
export async function analyzeProduct(
  productId: string,
  product: AnalyzerProduct,
  allProducts?: AnalyzerProduct[]
): Promise<AnalysisResult> {
  try {
    console.log(`[Analyzer] Analisando produto: ${product.title}`);

    // Executa análises em paralelo
    const [trendResult, opportunityResult, riskResult] = await Promise.all([
      calculateTrendScore(productId),
      calculateOpportunityScore(productId, product),
      analyzeRisks(productId, product),
    ]);

    // Análise de competição (requer todos os produtos)
    let competitionResult: {
      score: number;
      competitorCount: number;
      marketShare: number;
      saturationLevel: "LOW" | "MEDIUM" | "HIGH";
    } = {
      score: 50,
      competitorCount: 0,
      marketShare: 0,
      saturationLevel: "MEDIUM",
    };

    if (allProducts) {
      competitionResult = await calculateCompetitionScore(product, allProducts);
    }

    // Calcula confiança da análise
    let confidenceScore = 70; // Base 70%
    
    // Aumenta confiança se tem histórico
    const history = await getProductHistory(productId, 7);
    if (history.length > 5) {
      confidenceScore += 20;
    }

    // Aumenta confiança se tem avaliações
    if (product.ratingCount && product.ratingCount > 50) {
      confidenceScore += 10;
    }

    confidenceScore = Math.min(100, confidenceScore);

    // Monta resultado final
    const result: AnalysisResult = {
      trendScore: trendResult.score,
      opportunityScore: opportunityResult.score,
      competitionScore: competitionResult.score,

      trend: {
        salesAcceleration: trendResult.salesAcceleration,
        priceChange: trendResult.priceChange,
        ratingTrend: trendResult.ratingTrend,
        isTrending: trendResult.isTrending,
      },

      opportunity: {
        priceOpportunity: opportunityResult.priceOpportunity,
        demandLevel: opportunityResult.demandLevel,
        competitorCount: competitionResult.competitorCount,
        marketShare: competitionResult.marketShare,
        recommendation: opportunityResult.recommendation,
      },

      risk: {
        riskLevel: riskResult.riskLevel,
        riskFactors: riskResult.riskFactors,
      },

      confidenceScore,
    };

    console.log(`[Analyzer] Análise concluída: ${product.title}`);
    return result;
  } catch (error) {
    console.error("[Analyzer] Erro ao analisar produto:", error);
    throw error;
  }
}
