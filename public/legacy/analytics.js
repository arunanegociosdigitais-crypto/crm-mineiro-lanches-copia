(function () {
  function completedItems(range) {
    return state.orders.filter(function (order) {
      return order.status === "Concluído" && inFinanceRange(businessDateForOrder(order), range);
    });
  }

  function adsRevenueItems(range) {
    return (state.adsLeads || []).filter(function (lead) {
      return lead.origin === "Ads" && lead.stage === "Pedido confirmado" && lead.revenue != null && inFinanceRange(lead.convertedAt || lead.createdAt, range);
    });
  }

  function revenueBuckets(range) {
    const orders = completedItems(range);
    if (range.days <= 1) {
      return Array.from({ length: 8 }, function (_, index) {
        const start = index * 3;
        const end = start + 3;
        const orderTotalInBucket = orders.filter(function (order) {
          const time = new Date(businessDateForOrder(order) || order.createdAt);
          return time.getHours() >= start && time.getHours() < end;
        }).reduce(function (sum, order) { return sum + orderTotal(order); }, 0);
        const adsTotalInBucket = adsRevenueItems(range).filter(function (lead) {
          const time = new Date(lead.convertedAt || lead.createdAt);
          return time.getHours() >= start && time.getHours() < end;
        }).reduce(function (sum, lead) { return sum + num(lead.revenue); }, 0);
        const total = orderTotalInBucket + adsTotalInBucket;
        return { label: String(start).padStart(2, "0") + "h", title: String(start).padStart(2, "0") + "h–" + String(end).padStart(2, "0") + "h", total: total };
      });
    }
    const groupByMonth = range.days > 180;
    const step = groupByMonth ? 30 : range.days > 31 ? 7 : 1;
    const bucketRanges = [];
    if (groupByMonth) {
      for (let cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1); cursor < range.end; cursor.setMonth(cursor.getMonth() + 1)) {
        const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
        bucketRanges.push([cursor < range.start ? range.start : new Date(cursor), monthEnd > range.end ? range.end : monthEnd]);
      }
    } else {
      for (let cursor = new Date(range.start); cursor < range.end; cursor.setDate(cursor.getDate() + step)) {
        const bucketEnd = new Date(cursor); bucketEnd.setDate(bucketEnd.getDate() + step);
        bucketRanges.push([new Date(cursor), bucketEnd > range.end ? range.end : bucketEnd]);
      }
    }
    return bucketRanges.map(function (bucketRange) {
      const start = bucketRange[0];
      const end = bucketRange[1];
      const orderTotalInBucket = orders.filter(function (order) {
        const time = new Date(businessDateForOrder(order) || order.createdAt).getTime();
        return time >= start.getTime() && time < end.getTime();
      }).reduce(function (sum, order) { return sum + orderTotal(order); }, 0);
      const adsTotalInBucket = adsRevenueItems(range).filter(function (lead) {
        const time = new Date(lead.convertedAt || lead.createdAt).getTime();
        return time >= start.getTime() && time < end.getTime();
      }).reduce(function (sum, lead) { return sum + num(lead.revenue); }, 0);
      const total = orderTotalInBucket + adsTotalInBucket;
      const format = function (date) { return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(date); };
      const last = new Date(end.getTime() - 86400000);
      const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(start).replace(".", "") + "/" + String(start.getFullYear()).slice(-2);
      return { label: groupByMonth ? monthLabel : step === 1 ? format(start) : format(start) + "–" + format(last), title: format(start) + " a " + format(last), total: total };
    });
  }

  function renderRevenueTrend(range) {
    const buckets = revenueBuckets(range);
    const max = Math.max(1, ...buckets.map(function (bucket) { return bucket.total; }));
    const total = buckets.reduce(function (sum, bucket) { return sum + bucket.total; }, 0);
    const bars = buckets.map(function (bucket) {
      const height = bucket.total ? Math.max(5, bucket.total / max * 100) : 2;
      return '<div class="revenue-bar-item" title="' + safe(bucket.title) + ': ' + money(bucket.total) + '"><strong>' + (bucket.total ? money(bucket.total) : "—") + '</strong><div class="revenue-bar-track"><i style="height:' + height + '%"></i></div><span>' + safe(bucket.label) + '</span></div>';
    }).join("");
    return '<section class="card business-revenue-chart"><div class="card-head"><div><h2>Faturamento ao longo do período</h2><span class="card-meta">Pedidos concluídos + Ads informado · ' + safe(financeRangeLabel(range)) + '</span></div><strong class="text-green">' + money(total) + '</strong></div><div class="card-body"><div class="revenue-chart" aria-label="Faturamento por ' + (range.days > 1 ? "dia" : "faixa de horário") + '">' + bars + '</div></div></section>';
  }

  function renderCommerceBreakdowns(range) {
    const orders = completedItems(range);
    const methods = new Map();
    const products = new Map();
    orders.forEach(function (order) {
      const payments = Array.isArray(order.payments) ? order.payments : [];
      const paidTotal = payments.reduce(function (sum, payment) { return sum + num(payment.amount); }, 0);
      if (payments.length && paidTotal > 0) payments.forEach(function (payment) {
        const method = payment.method || "A cobrar";
        const companySalesShare = orderTotal(order) * num(payment.amount) / paidTotal;
        methods.set(method, (methods.get(method) || 0) + companySalesShare);
      });
      else methods.set("A cobrar", (methods.get("A cobrar") || 0) + orderTotal(order));
      (order.items || []).forEach(function (item) {
        const name = item.name || getProduct(item.productId)?.name || "Produto sem nome";
        const row = products.get(name) || { name: name, quantity: 0, revenue: 0 };
        row.quantity += num(item.qty);
        row.revenue += num(item.price) * num(item.qty);
        products.set(name, row);
      });
    });
    const paymentRows = Array.from(methods.entries()).map(function (entry) { return { name: entry[0], amount: entry[1] }; }).sort(function (a, b) { return b.amount - a.amount; });
    const paymentMax = Math.max(1, ...paymentRows.map(function (row) { return row.amount; }));
    const paymentHtml = paymentRows.length ? '<div class="dashboard-metric-list">' + paymentRows.map(function (row) {
      return '<div class="dashboard-metric-row"><div><strong>' + safe(row.name) + '</strong><span>' + money(row.amount) + '</span></div><div class="dashboard-metric-track"><i style="width:' + Math.max(2, row.amount / paymentMax * 100) + '%"></i></div></div>';
    }).join("") + '</div>' : empty("wallet", "Sem pagamentos no período", "As formas de pagamento aparecerão depois das vendas.");
    const bestSellers = Array.from(products.values()).sort(function (a, b) { return b.quantity - a.quantity || b.revenue - a.revenue; }).slice(0, 5);
    const productHtml = bestSellers.length ? '<div class="dashboard-product-list">' + bestSellers.map(function (row, index) {
      return '<div class="dashboard-product-row"><span class="dashboard-product-rank">' + (index + 1) + '</span><div><strong>' + safe(row.name) + '</strong><small>' + row.quantity + ' vendidos</small></div><span class="dashboard-product-sales">' + money(row.revenue) + '</span></div>';
    }).join("") + '</div>' : empty("box", "Sem produtos vendidos", "O ranking usa apenas pedidos concluídos.");
    return '<div class="home-columns dashboard-breakdowns"><section class="card"><div class="card-head"><div><h2>Vendas por forma de pagamento</h2><span class="card-meta">Cartão, Pix, dinheiro e fiado</span></div></div><div class="card-body">' + paymentHtml + '</div></section><section class="card"><div class="card-head"><div><h2>Produtos mais vendidos</h2><span class="card-meta">Quantidade e faturamento no período</span></div></div><div class="card-body">' + productHtml + '</div></section></div>';
  }

  function renderBusinessHighlights(orders, range) {
    const days = new Map();
    const products = new Map();
    const hours = Array.from({ length: 8 }, function (_, index) { return { start: index * 3, end: index * 3 + 3, count: 0 }; });
    orders.forEach(function (order) {
      const rawDate = businessDateForOrder(order) || order.createdAt;
      const date = new Date(rawDate);
      if (!Number.isFinite(date.getTime())) return;
      const key = localDateKey(date);
      const row = days.get(key) || { key: key, orders: 0, completed: 0, revenue: 0 };
      row.orders += 1;
      if (order.status === "Concluído") {
        row.completed += 1;
        row.revenue += orderTotal(order);
        (order.items || []).forEach(function (item) {
          const name = item.name || getProduct(item.productId)?.name || "Produto sem nome";
          const product = products.get(name) || { name: name, quantity: 0 };
          product.quantity += num(item.qty);
          products.set(name, product);
        });
      }
      const hour = hours[Math.min(7, Math.floor(date.getHours() / 3))];
      hour.count += 1;
      days.set(key, row);
    });
    adsRevenueItems(range).forEach(function (lead) {
      const date = new Date(lead.convertedAt || lead.createdAt);
      if (!Number.isFinite(date.getTime())) return;
      const key = localDateKey(date);
      const row = days.get(key) || { key: key, orders: 0, completed: 0, revenue: 0, adsConversions: 0 };
      row.revenue += num(lead.revenue);
      row.adsConversions = (row.adsConversions || 0) + 1;
      days.set(key, row);
    });
    const dayRows = Array.from(days.values());
    const bestDay = dayRows.filter(function (day) { return day.completed > 0 || day.adsConversions > 0; }).sort(function (a, b) { return b.revenue - a.revenue || b.completed - a.completed || a.key.localeCompare(b.key); })[0];
    const peakDay = dayRows.sort(function (a, b) { return b.orders - a.orders || a.key.localeCompare(b.key); })[0];
    const bestProduct = Array.from(products.values()).sort(function (a, b) { return b.quantity - a.quantity || a.name.localeCompare(b.name); })[0];
    const peakHour = hours.slice().sort(function (a, b) { return b.count - a.count || a.start - b.start; })[0];
    const formatDay = function (key) {
      if (!key) return "—";
      return new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).format(parseLocalDate(key)).replace(/\./g, "");
    };
    const card = function (label, value, detail, kind, glyph) {
      return '<article class="business-highlight ' + kind + '"><span class="business-highlight-icon">' + icon(glyph) + '</span><div><span class="business-highlight-label">' + label + '</span><strong>' + value + '</strong><small>' + detail + '</small></div></article>';
    };
    const bestDayCard = bestDay
      ? card("Melhor dia · faturamento", safe(formatDay(bestDay.key)), money(bestDay.revenue) + " · " + bestDay.completed + " pedidos + " + (bestDay.adsConversions || 0) + " conversões Ads", "is-gold", "chart")
      : card("Melhor dia · faturamento", "Sem vendas", "Nenhum pedido concluído neste período", "is-gold", "chart");
    const weekdayName = function (key) {
      return key ? new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(parseLocalDate(key)) : "—";
    };
    const peakDateLabel = function (key) {
      return key ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(parseLocalDate(key)) : "";
    };
    const peakDayCard = peakDay
      ? card("Dia de pico · pedidos", safe(weekdayName(peakDay.key)), peakDateLabel(peakDay.key) + " · " + peakDay.orders + " pedidos", "is-gold", "order")
      : card("Dia de pico · pedidos", "Sem pedidos", "Nenhum pedido neste período", "is-gold", "clock");
    const bestProductCard = bestProduct
      ? card("Mais vendido no período", safe(bestProduct.name), num(bestProduct.quantity) + " unidades em pedidos concluídos", "is-gold", "box")
      : card("Mais vendido no período", "Sem vendas", "Os produtos aparecem após pedidos concluídos", "is-gold", "box");
    const peakHourCard = peakHour && peakHour.count
      ? card("Horário com mais pedidos", String(peakHour.start).padStart(2, "0") + "h–" + String(peakHour.end).padStart(2, "0") + "h", peakHour.count + " pedidos no período selecionado", "is-gold", "clock")
      : card("Horário com mais pedidos", "Sem movimento", "Nenhum pedido neste período", "is-gold", "clock");
    return '<section class="card business-insight-panel" aria-label="Destaques do período selecionado"><div class="card-head"><div><h2>Destaques do período</h2><span class="card-meta">' + safe(financeRangeLabel(businessRange())) + '</span></div><span class="business-insight-spark">' + icon("chart") + '</span></div><div class="business-insight-list">' + bestDayCard + peakDayCard + bestProductCard + peakHourCard + '</div></section>';
  }

  function renderBusinessOrderActivity(range, orders) {
    let bucketDefs = [];
    if (range.days <= 1) {
      bucketDefs = Array.from({ length: 8 }, function (_, index) {
        const from = index * 3;
        return { startHour: from, endHour: from + 3, label: String(from).padStart(2, "0") + "h", title: String(from).padStart(2, "0") + "h–" + String(from + 3).padStart(2, "0") + "h" };
      });
    } else {
      const groupByMonth = range.days > 180;
      const step = groupByMonth ? 30 : range.days > 31 ? 7 : 1;
      const dates = [];
      if (groupByMonth) {
        for (let cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1); cursor < range.end; cursor.setMonth(cursor.getMonth() + 1)) {
          const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
          dates.push([cursor < range.start ? range.start : new Date(cursor), end > range.end ? range.end : end]);
        }
      } else {
        for (let cursor = new Date(range.start); cursor < range.end; cursor.setDate(cursor.getDate() + step)) {
          const end = new Date(cursor); end.setDate(end.getDate() + step);
          dates.push([new Date(cursor), end > range.end ? range.end : end]);
        }
      }
      dates.forEach(function (dateRange) {
        const start = dateRange[0];
        const clippedEnd = dateRange[1];
        const last = new Date(clippedEnd.getTime() - 86400000);
        const fmt = function (date) { return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(date); };
        const label = groupByMonth ? new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(start).replace(".", "") + "/" + String(start.getFullYear()).slice(-2) : (step === 1 ? String(start.getDate()).padStart(2, "0") : fmt(start) + "–" + fmt(last));
        bucketDefs.push({ start: start, end: clippedEnd, label: label, title: fmt(start) + " a " + fmt(last) });
      });
    }
    const buckets = bucketDefs.map(function (bucket) {
      const count = orders.filter(function (order) {
        const date = new Date(businessDateForOrder(order) || order.createdAt);
        if (bucket.startHour != null) return date >= range.start && date < range.end && date.getHours() >= bucket.startHour && date.getHours() < bucket.endHour;
        return date >= bucket.start && date < bucket.end;
      }).length;
      return Object.assign({}, bucket, { count: count });
    });
    const max = Math.max(1, ...buckets.map(function (bucket) { return bucket.count; }));
    const chartClass = "activity-chart business-activity-chart" + (range.days > 14 && range.days <= 180 ? " is-long" : "");
    const chart = '<div class="' + chartClass + '" aria-label="Pedidos por dia ou faixa de horário">' + buckets.map(function (bucket) {
      return '<div class="activity-bar-item" title="' + safe(bucket.title || bucket.label) + ': ' + bucket.count + ' pedidos"><strong>' + bucket.count + '</strong><div class="activity-bar-track"><i style="height:' + (bucket.count ? Math.max(7, bucket.count / max * 100) : 2) + '%"></i></div><span>' + safe(bucket.label) + '</span></div>';
    }).join("") + '</div>';
    const peak = buckets.filter(function (bucket) { return bucket.count > 0; }).sort(function (a, b) { return b.count - a.count; })[0];
    const deliveries = orders.filter(function (order) { return order.type === "Delivery"; });
    const typeCounts = ["Delivery", "Balcão", "Mesa"].map(function (type) { return { type: type, count: orders.filter(function (order) { return order.type === type; }).length }; }).sort(function (a, b) { return b.count - a.count; });
    const leader = typeCounts[0]?.count ? typeCounts[0].type + " · " + typeCounts[0].count : "Sem pedidos";
    const dailyCounts = new Map();
    orders.forEach(function (order) {
      const date = new Date(businessDateForOrder(order) || order.createdAt);
      if (!Number.isFinite(date.getTime()) || date < range.start || date >= range.end) return;
      const key = localDateKey(date);
      dailyCounts.set(key, (dailyCounts.get(key) || 0) + 1);
    });
    const dailyPeak = Array.from(dailyCounts.entries()).sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); })[0];
    const peakLabel = range.days > 1 ? "Dia de pico" : "Horário de pico";
    const peakValue = range.days > 1 && dailyPeak ? new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(parseLocalDate(dailyPeak[0])) : (peak ? (peak.title || peak.label) : "Sem pedidos");
    const peakDetail = range.days > 1 && dailyPeak ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(parseLocalDate(dailyPeak[0])) + " · " + dailyPeak[1] + " pedidos registrados" : (peak ? peak.count + " pedidos registrados" : "Nenhum pedido neste período");
    const insights = '<div class="activity-insights"><div><span>' + peakLabel + '</span><strong>' + safe(peakValue) + '</strong><small>' + peakDetail + '</small></div><div><span>Tipo mais usado</span><strong>' + safe(leader) + '</strong><small>Delivery, balcão e salão</small></div><div><span>Participação do delivery</span><strong>' + (orders.length ? Math.round(deliveries.length / orders.length * 100) : 0) + '%</strong><small>' + deliveries.length + ' de ' + orders.length + ' pedidos</small></div><div><span>Cancelamentos</span><strong>' + orders.filter(function (order) { return order.status === "Cancelado"; }).length + '</strong><small>Pedidos cancelados no período</small></div></div>';
    return chart + insights;
  }

  function dateRange(startDate, endDate, mode) {
    const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const last = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    const end = new Date(last); end.setDate(end.getDate() + 1);
    return { mode: mode, start: start, end: end, days: Math.max(1, Math.round((last - start) / 86400000) + 1), selectedEnd: last };
  }

  function businessRange() {
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let end = new Date(start);
    if (!ui.businessPeriod) {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const businessDates = state.orders.map(function (order) { return new Date(businessDateForOrder(order) || 0); }).filter(function (date) { return Number.isFinite(date.getTime()) && date.getTime() > 0; });
      const hasCurrentMonth = businessDates.some(function (date) { return date >= monthStart; });
      const latestDate = businessDates.reduce(function (latest, date) { return date > latest ? date : latest; }, new Date(0));
      if (hasCurrentMonth) ui.businessPeriod = "current-month";
      else if (latestDate.getTime() > 0 && latestDate >= previousMonthStart) ui.businessPeriod = "previous-month";
      else if (latestDate.getTime() > 0) {
        ui.businessPeriod = "selected";
        ui.businessStartDate = localDateKey(new Date(latestDate.getFullYear(), latestDate.getMonth(), 1));
        ui.businessEndDate = localDateKey(latestDate);
      } else ui.businessPeriod = "today";
    }
    const mode = ui.businessPeriod;
    if (mode === "yesterday") { start.setDate(start.getDate() - 1); end = new Date(start); }
    else if (mode === "previous-month") { start = new Date(now.getFullYear(), now.getMonth() - 1, 1); end = new Date(now.getFullYear(), now.getMonth(), 0); }
    else if (mode === "current-month") { start = new Date(now.getFullYear(), now.getMonth(), 1); end = new Date(now.getFullYear(), now.getMonth() + 1, 0); }
    else if (mode === "current-year") { start = new Date(now.getFullYear(), 0, 1); end = new Date(now.getFullYear(), 11, 31); }
    else if (mode === "selected") { start = parseLocalDate(ui.businessStartDate); end = parseLocalDate(ui.businessEndDate); }
    return dateRange(start, end, mode);
  }

  function businessDateForOrder(order) {
    return ui.businessDateBasis === "order" ? order.createdAt : (order.completedAt || order.createdAt);
  }

  function businessPeriodControls(range) {
    const buttons = [["today", "Hoje"], ["yesterday", "Ontem"], ["previous-month", "Mês anterior"], ["current-month", "Mês atual"], ["current-year", "Este ano"]];
    const presets = buttons.map(function (item) {
      return '<button type="button" class="business-date-preset ' + (range.mode === item[0] ? "active" : "") + '" data-business-period="' + item[0] + '">' + item[1] + '</button>';
    }).join("");
    const from = ui.businessDraftStart || ui.businessStartDate || localDateKey(range.start);
    const until = ui.businessDraftEnd || ui.businessEndDate || localDateKey(range.selectedEnd || range.start);
    return '<section class="business-filter-panel"><div class="business-filter-heading"><span class="business-filter-symbol">' + icon("calendar") + '</span><div><strong>Período do painel</strong><small>Escolha o intervalo que deseja analisar</small></div></div><div class="business-filter-controls"><label class="business-filter-select"><span>Considerar</span><select class="select" data-change="business-date-basis"><option value="completed"' + (ui.businessDateBasis !== "order" ? " selected" : "") + '>Data de conclusão</option><option value="order"' + (ui.businessDateBasis === "order" ? " selected" : "") + '>Data do pedido</option></select></label><div class="business-presets" aria-label="Períodos rápidos">' + presets + '</div><label class="business-date-input"><span>De</span><input class="field" type="date" data-change="business-start-date" value="' + safe(from) + '"></label><label class="business-date-input"><span>Até</span><input class="field" type="date" data-change="business-end-date" value="' + safe(until) + '"></label><button class="btn business-search-button" type="button" data-action="business-search">' + icon("search") + 'Aplicar</button></div></section>';
  }

  function businessKpiCard(label, value, glyph, color, foot) {
    return '<article class="business-kpi ' + color + '"><div><span>' + label + '</span><strong>' + value + '</strong>' + (foot ? '<small>' + foot + '</small>' : '') + '</div><i>' + icon(glyph) + '</i></article>';
  }

  function renderMineiroBusinessDashboard() {
    const range = businessRange();
    const orders = state.orders.filter(function (order) { return inFinanceRange(businessDateForOrder(order), range); });
    const completed = orders.filter(function (order) { return order.status === "Concluído"; });
    const sales = completed.reduce(function (sum, order) { return sum + orderTotal(order); }, 0);
    const confirmedAds = adsRevenueItems(range);
    const adsRevenue = confirmedAds.reduce(function (sum, lead) { return sum + num(lead.revenue); }, 0);
    const companyRevenue = sales + adsRevenue;
    const avgTicket = completed.length ? sales / completed.length : 0;
    const discounts = completed.reduce(function (sum, order) { return sum + num(order.discount); }, 0);
    const items = completed.reduce(function (sum, order) { return sum + (order.items || []).reduce(function (qty, item) { return qty + num(item.qty); }, 0); }, 0);
    const served = new Set(completed.map(function (order) { return order.customerId; }).filter(Boolean)).size;
    const lifetimeOrders = state.orders.filter(function (order) { return order.status === "Concluído"; });
    const lifetimeSales = lifetimeOrders.reduce(function (sum, order) { return sum + orderTotal(order); }, 0);
    const lifetimeCustomers = new Set(lifetimeOrders.map(function (order) { return order.customerId; }).filter(Boolean)).size;
    const ltv = lifetimeCustomers ? lifetimeSales / lifetimeCustomers : 0;
    const services = completed.reduce(function (sum, order) { return sum + num(order.serviceAmount ?? order.serviceFee ?? order.serviceTotal); }, 0);
    const movements = (state.financeMovements || []).filter(function (move) { return inFinanceRange(move.date || move.createdAt, range); });
    const otherIncome = movements.filter(function (move) { return move.kind === "Receita"; }).reduce(function (sum, move) { return sum + num(move.amount); }, 0);
    const adsExpenses = (state.adsExpenses || []).filter(function (expense) { return inFinanceRange(expense.spentAt, range); });
    const adsSpend = adsExpenses.reduce(function (sum, expense) { return sum + num(expense.amount); }, 0);
    const income = companyRevenue + otherIncome;
    const expenses = movements.filter(function (move) { return move.kind === "Despesa"; }).reduce(function (sum, move) { return sum + num(move.amount); }, 0) + adsSpend;
    const deliveryOrders = orders.filter(function (order) { return order.type === "Delivery" && order.status !== "Cancelado"; });
    const deliveryFees = deliveryOrders.reduce(function (sum, order) { return sum + num(order.deliveryFee ?? state.business.deliveryFee ?? 6); }, 0);
    const rangeLabel = safe(financeRangeLabel(range));
    const deliveryRate = money(state.business.deliveryFee ?? 6);
    const mainKpis = [
      businessKpiCard("Faturamento da empresa", money(companyRevenue), "money", "feature-gold", "Pedidos concluídos + Ads informados · taxa fora do total"),
      businessKpiCard("Pedidos no período", String(orders.length), "order", "feature-dark accent-gold", completed.length + " concluídos"),
      businessKpiCard("Ticket médio", money(avgTicket), "tag", "feature-dark accent-gold", "Por pedido concluído"),
      businessKpiCard("Entregas cadastradas", String(deliveryOrders.length), "truck", "feature-dark accent-gold", money(deliveryFees) + " em taxas separadas")
    ].join("");
    const detailKpis = [
      businessKpiCard("Total de serviços", money(services), "settings", "neutral accent-gold", ""),
      businessKpiCard("Total de descontos", money(discounts), "percent", "neutral accent-gold", ""),
      businessKpiCard("Pedidos cancelados", String(orders.filter(function (order) { return order.status === "Cancelado"; }).length), "close", "neutral accent-gold", ""),
      businessKpiCard("Pessoas atendidas", String(served), "users", "neutral accent-gold", ""),
      businessKpiCard("LTV médio", money(ltv), "chart", "neutral accent-gold", "Histórico de vendas"),
      businessKpiCard("Média de itens", completed.length ? (items / completed.length).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0,00", "box", "neutral accent-gold", "Por pedido concluído")
    ].join("");
    const deliveryPanel = '<section class="card business-delivery-card"><div class="card-head"><div><h2>Delivery e repasses</h2><span class="card-meta">Taxas de entrega separadas das vendas</span></div><span class="badge yellow">' + deliveryOrders.filter(function (order) { return order.status === "Concluído"; }).length + ' concluídas</span></div><div class="delivery-overview"><div><span>Entregas cadastradas</span><strong>' + deliveryOrders.length + '</strong></div><div><span>Taxa por entrega</span><strong>' + deliveryRate + '</strong></div><div><span>Total de taxas</span><strong>' + money(deliveryFees) + '</strong></div></div><div class="delivery-fee-note">A taxa fica registrada no Delivery e não entra no faturamento da empresa.</div></section>';
    const financialPanel = '<section class="business-financial-panel"><div><span>Receitas no período</span><strong>' + money(income) + '</strong><small>Pedidos concluídos, Ads e outras receitas</small></div><div><span>Despesas no período</span><strong>' + money(expenses) + '</strong><small>Financeiro + gastos de Ads (' + money(adsSpend) + ')</small></div><div><span>Saldo realizado</span><strong>' + money(income - expenses) + '</strong><small>Receitas menos despesas, incluindo Ads</small></div></section>';
    const dashboardToolbar = '<header class="business-dashboard-toolbar"><div class="business-dashboard-title"><span class="business-eyebrow">PAINEL DO SEU NEGÓCIO</span><h1>Meu Negócio</h1><p><strong>' + safe(state.business.name || "Mineiro Lanches") + '</strong><span>' + safe(state.business.address || "Abaeté, MG") + '</span></p></div><div class="business-toolbar-actions"><div class="business-range-chip"><span>PERÍODO SELECIONADO</span><strong>' + rangeLabel + '</strong></div>' + consumerCloudStatusMarkup() + '<button class="btn btn-primary" type="button" data-view="finance">' + icon("wallet") + 'Abrir Financeiro</button></div></header>';
    const dashboardContent = '<section class="business-kpi-grid" aria-label="Indicadores principais">' + mainKpis + '</section>' +
      '<div class="business-analysis-grid"><div class="business-analysis-primary"><section class="card business-orders-chart"><div class="card-head"><div><h2>Quantidade de pedidos</h2><span class="card-meta">Volume por dia ou faixa de horário · ' + rangeLabel + '</span></div><strong>' + orders.length + '</strong></div><div class="card-body">' + renderBusinessOrderActivity(range, orders) + '</div></section>' + renderRevenueTrend(range) + '</div><aside class="business-analysis-aside">' + renderBusinessHighlights(orders, range) + deliveryPanel + '</aside></div>' +
      '<section class="business-secondary-section"><div class="business-section-heading"><div><span class="business-eyebrow">INDICADORES COMPLEMENTARES</span><h2>Detalhes da operação</h2></div><span>Dados do mesmo período selecionado</span></div><div class="business-secondary-grid">' + detailKpis + '</div></section>' +
      financialPanel +
      renderCommerceBreakdowns(range);
    return '<div class="business-dashboard-layout"><div class="content-stack business-dashboard-content">' + dashboardToolbar + businessPeriodControls(range) + dashboardContent + '</div></div>';
  }

  renderBusinessDashboard = renderMineiroBusinessDashboard;

  const renderOriginalAdsFunnel = renderAdsFunnel;
  function adsRange() {
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let end = new Date(start);
    const mode = ui.adsPeriod || "day";
    if (mode === "month") { start = new Date(now.getFullYear(), now.getMonth(), 1); end = new Date(now.getFullYear(), now.getMonth() + 1, 0); }
    else if (mode === "year") { start = new Date(now.getFullYear(), 0, 1); end = new Date(now.getFullYear(), 11, 31); }
    else if (mode === "selected") { start = parseLocalDate(ui.adsStartDate); end = parseLocalDate(ui.adsEndDate); }
    return dateRange(start, end, mode === "day" ? "today" : mode);
  }

  function adsPeriodControls(range) {
    const choices = [["day", "Dia"], ["month", "Mês"], ["year", "Ano"], ["selected", "Data selecionada"]];
    const buttons = choices.map(function (item) { return '<button type="button" class="filter-tab ' + ((ui.adsPeriod || "day") === item[0] ? "active" : "") + '" data-ads-period="' + item[0] + '">' + item[1] + '</button>'; }).join("");
    const startValue = ui.adsDraftStart || ui.adsStartDate || localDateKey(range.start);
    const endValue = ui.adsDraftEnd || ui.adsEndDate || localDateKey(range.selectedEnd || range.start);
    const dates = (ui.adsPeriod || "day") === "selected" ? '<div class="ads-date-controls"><label class="finance-date-control"><span>De</span><input class="field" type="date" data-change="ads-start-date" value="' + safe(startValue) + '"></label><label class="finance-date-control"><span>Até</span><input class="field" type="date" data-change="ads-end-date" value="' + safe(endValue) + '"></label><button type="button" class="btn btn-small" data-action="ads-apply-range">Aplicar período</button></div>' : '<span class="finance-range-label">' + safe(financeRangeLabel(range)) + '</span>';
    return '<div class="ads-period-toolbar"><div class="tabs-row">' + buttons + '</div>' + dates + '</div>';
  }

  function renderAdsPeriodChart(range) {
    const leads = state.adsLeads || [];
    const expenses = state.adsExpenses || [];
    const groupByMonth = range.mode === "year" || range.days > 180;
    const step = groupByMonth ? 30 : range.days > 31 ? 7 : 1;
    const buckets = [];
    const bucketRanges = [];
    if (groupByMonth) {
      for (let cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1); cursor < range.end; cursor.setMonth(cursor.getMonth() + 1)) {
        const bucketStart = new Date(cursor);
        const bucketEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
        bucketRanges.push([bucketStart < range.start ? range.start : bucketStart, bucketEnd > range.end ? range.end : bucketEnd]);
      }
    } else {
      for (let cursor = new Date(range.start); cursor < range.end; cursor.setDate(cursor.getDate() + step)) {
        const bucketStart = new Date(cursor);
        const bucketEnd = new Date(cursor); bucketEnd.setDate(bucketEnd.getDate() + step);
        bucketRanges.push([bucketStart, bucketEnd > range.end ? range.end : bucketEnd]);
      }
    }
    bucketRanges.forEach(function (bucketRange) {
      const bucketStart = bucketRange[0];
      const bucketEnd = bucketRange[1];
      const inBucket = function (value) { const time = new Date(value || 0).getTime(); return Number.isFinite(time) && time >= bucketStart.getTime() && time < bucketEnd.getTime(); };
      const bucketLeads = leads.filter(function (lead) { return inBucket(lead.createdAt); });
      const converted = leads.filter(function (lead) { return lead.origin === "Ads" && lead.stage === "Pedido confirmado" && inBucket(lead.convertedAt || lead.createdAt); });
      buckets.push({ start: bucketStart, end: bucketEnd, leads: bucketLeads.length, orders: converted.reduce(function (sum, lead) { return sum + (lead.adsOrders == null ? 1 : num(lead.adsOrders)); }, 0), revenue: converted.reduce(function (sum, lead) { return sum + num(lead.revenue); }, 0), spend: expenses.filter(function (item) { return inBucket(item.spentAt); }).reduce(function (sum, item) { return sum + num(item.amount); }, 0) });
    });
    const maxValue = Math.max(1, ...buckets.map(function (item) { return Math.max(item.revenue, item.spend); }));
    const fmt = function (date) { return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(date); };
    const body = buckets.map(function (item) {
      const monthName = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(item.start).replace(".", "");
      const label = groupByMonth ? monthName + "/" + String(item.start.getFullYear()).slice(-2) : fmt(item.start);
      return '<div class="ads-period-bar-item" title="' + safe(label) + '"><div class="ads-period-bar-values"><span>' + item.leads + ' contatos · ' + item.orders + ' pedidos</span><small>' + money(item.revenue) + ' fat. · ' + money(item.spend) + ' gasto</small></div><div class="ads-period-bar-track"><i class="revenue" style="height:' + (item.revenue ? Math.max(4, item.revenue / maxValue * 100) : 2) + '%"></i><i class="spend" style="height:' + (item.spend ? Math.max(4, item.spend / maxValue * 100) : 2) + '%"></i></div><span class="ads-period-bar-label">' + safe(label) + '</span></div>';
    }).join("");
    return '<section class="card ads-period-chart"><div class="card-head"><div><h2>Resultado de Ads por período</h2><span class="card-meta">' + safe(financeRangeLabel(range)) + ' · somente gastos informados manualmente</span></div><div class="ads-chart-legend"><span><i class="revenue"></i>Faturamento</span><span><i class="spend"></i>Gasto</span></div></div><div class="card-body"><div class="ads-period-chart-scroll"><div class="ads-period-chart-grid">' + (body || empty("chart", "Sem dados neste período", "Classificações e gastos registrados aparecerão aqui.")) + '</div></div></div></section>';
  }

  renderAdsFunnel = function () {
    const originalRange = financeRange;
    const originalControls = renderPeriodControls;
    financeRange = adsRange;
    renderPeriodControls = adsPeriodControls;
    try {
      let html = renderOriginalAdsFunnel();
      const marker = '<section class="card"><div class="card-head"><div><h2>Funil de conversas</h2>';
      const index = html.indexOf(marker);
      if (index >= 0) html = html.slice(0, index) + renderAdsPeriodChart(adsRange()) + html.slice(index);
      return html;
    } finally {
      financeRange = originalRange;
      renderPeriodControls = originalControls;
    }
  };

  ROOT.addEventListener("click", function (event) {
    const target = event.target.closest("button[data-business-period], button[data-ads-period], button[data-action='business-search'], button[data-action='ads-apply-range']");
    if (!target) return;
    if (target.dataset.businessPeriod) {
      ui.businessPeriod = target.dataset.businessPeriod;
      if (target.dataset.businessPeriod !== "selected") {
        const range = businessRange();
        ui.businessStartDate = localDateKey(range.start);
        ui.businessEndDate = localDateKey(range.selectedEnd || range.start);
        ui.businessDraftStart = ui.businessStartDate;
        ui.businessDraftEnd = ui.businessEndDate;
      }
      render();
      return;
    }
    if (target.dataset.adsPeriod) { ui.adsPeriod = target.dataset.adsPeriod; render(); return; }
    if (target.dataset.action === "business-search") {
      const start = parseLocalDate(ui.businessDraftStart || ui.businessStartDate || localDateKey(new Date()));
      const end = parseLocalDate(ui.businessDraftEnd || ui.businessEndDate || localDateKey(new Date()));
      ui.businessStartDate = localDateKey(start <= end ? start : end);
      ui.businessEndDate = localDateKey(end >= start ? end : start);
      ui.businessDraftStart = ui.businessStartDate;
      ui.businessDraftEnd = ui.businessEndDate;
      ui.businessPeriod = "selected";
      render();
      return;
    }
    if (target.dataset.action === "ads-apply-range") {
      const start = parseLocalDate(ui.adsDraftStart || ui.adsStartDate || localDateKey(new Date()));
      const end = parseLocalDate(ui.adsDraftEnd || ui.adsEndDate || localDateKey(new Date()));
      ui.adsStartDate = localDateKey(start <= end ? start : end);
      ui.adsEndDate = localDateKey(end >= start ? end : start);
      ui.adsDraftStart = ui.adsStartDate;
      ui.adsDraftEnd = ui.adsEndDate;
      ui.adsPeriod = "selected";
      render();
    }
  });

  ROOT.addEventListener("change", function (event) {
    const target = event.target;
    if (target.dataset.change === "business-start-date") ui.businessDraftStart = target.value;
    else if (target.dataset.change === "business-end-date") ui.businessDraftEnd = target.value;
    else if (target.dataset.change === "business-date-basis") { ui.businessDateBasis = target.value; render(); }
    else if (target.dataset.change === "ads-start-date") ui.adsDraftStart = target.value;
    else if (target.dataset.change === "ads-end-date") ui.adsDraftEnd = target.value;
  });

  render();
})();
