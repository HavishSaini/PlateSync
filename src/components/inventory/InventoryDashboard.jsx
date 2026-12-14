import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faBoxesStacked,
  faScaleBalanced,
  faTriangleExclamation,
  faCircleXmark,
  faClock,
  faIndianRupeeSign,
  faPlus,
  faRightLeft,
  faUtensils,
  faClockRotateLeft,
  faChartPie,
  faDatabase,
  faCircleCheck,
} from '@fortawesome/free-solid-svg-icons'
import {
  formatCurrencyINR,
  formatNumber,
  getExpiringItems,
  getInventoryItems,
  getInventorySummary,
  getInventoryTransactions,
  getLowStockItems,
  getMealConsumptions,
  getOutOfStockItems,
  seedSampleInventory,
} from '../../utils/inventoryStorage'
import { useToast } from '../../context/ToastContext'
import IngredientManagement from './IngredientManagement'
import IngredientForm from './IngredientForm'
import StockTransactionModal from './StockTransactionModal'
import MealConsumption from './MealConsumption'
import InventoryAlerts from './InventoryAlerts'
import InventoryHistory from './InventoryHistory'
import AIInventoryInsights from '../ai/AIInventoryInsights'
import './InventoryDashboard.css'

const SUB_TABS = [
  { key: 'overview', label: 'Overview', icon: faChartPie },
  { key: 'ingredients', label: 'Ingredients', icon: faBoxesStacked },
  { key: 'meal', label: 'Meal Consumption', icon: faUtensils },
  { key: 'alerts', label: 'Alerts & Expiry', icon: faTriangleExclamation },
  { key: 'history', label: 'Transaction History', icon: faClockRotateLeft },
]

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  color: 'var(--text-primary)',
  fontSize: '12.5px',
}

export default function InventoryDashboard({ user }) {
  const { addToast } = useToast()
  const [subTab, setSubTab] = useState('overview')
  const [refreshTick, setRefreshTick] = useState(0)

  // Modals
  const [showIngredientModal, setShowIngredientModal] = useState(false)
  const [editingIngredient, setEditingIngredient] = useState(null)
  const [txModalState, setTxModalState] = useState({
    open: false,
    ingredientId: '',
    type: 'Stock Added',
  })

  useEffect(() => {
    const handleSync = () => setRefreshTick(t => t + 1)
    window.addEventListener('plateSyncInventoryUpdate', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('plateSyncInventoryUpdate', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [])

  const bumpRefresh = () => setRefreshTick(t => t + 1)

  const ingredients = useMemo(
    () => getInventoryItems(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick]
  )

  const summary = useMemo(
    () => getInventorySummary(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick]
  )

  const lowStockItems = useMemo(
    () => getLowStockItems(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick]
  )

  const outOfStockItems = useMemo(
    () => getOutOfStockItems(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick]
  )

  const expiryInfo = useMemo(
    () => getExpiringItems(7),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick]
  )

  const recentTransactions = useMemo(
    () => getInventoryTransactions().slice(0, 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick]
  )

  const mealConsumptions = useMemo(
    () => getMealConsumptions(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick]
  )

  const openAddIngredient = () => {
    setEditingIngredient(null)
    setShowIngredientModal(true)
  }

  const openEditIngredient = (item) => {
    setEditingIngredient(item)
    setShowIngredientModal(true)
  }

  const openTransactionModal = (ingredientId = '', type = 'Stock Added') => {
    setTxModalState({
      open: true,
      ingredientId: ingredientId || (ingredients[0]?.id ?? ''),
      type,
    })
  }

  const handleLoadSampleData = () => {
    const res = seedSampleInventory()
    if (!res.success) {
      addToast({ message: res.error, type: 'info' })
    } else {
      addToast({
        message: `Loaded ${res.count} mess-menu ingredients into inventory.`,
        type: 'success',
      })
      bumpRefresh()
    }
  }

  return (
    <div className="inv-section">
      {/* Top Toolbar */}
      <div className="inv-toolbar">
        <div className="inv-toolbar-left">
          <p className="section-label">MESS ADMIN · INVENTORY MANAGEMENT</p>
          <h2>Kitchen Stock, Purchases &amp; Consumption</h2>
          <p>
            Track raw ingredients, unit-safe stock balances, expiry dates, and optional meal-wise usage
            {user?.hostel ? ` · ${user.hostel}` : ''}.
          </p>
        </div>

        <div className="inv-toolbar-actions">
          {ingredients.length === 0 && (
            <button
              type="button"
              className="inv-btn inv-btn-secondary"
              onClick={handleLoadSampleData}
            >
              <FontAwesomeIcon icon={faDatabase} />
              Load Mess Menu Inventory
            </button>
          )}
          <button
            type="button"
            className="inv-btn inv-btn-secondary"
            onClick={() => openTransactionModal('', 'Stock Added')}
            disabled={ingredients.length === 0}
          >
            <FontAwesomeIcon icon={faRightLeft} />
            Stock Transaction
          </button>
          <button
            type="button"
            className="inv-btn inv-btn-primary"
            onClick={openAddIngredient}
          >
            <FontAwesomeIcon icon={faPlus} />
            Add Ingredient
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inv-subtabs" role="tablist" aria-label="Inventory sections">
        {SUB_TABS.map(tab => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={subTab === tab.key}
            className={`inv-subtab-btn${subTab === tab.key ? ' active' : ''}`}
            onClick={() => setSubTab(tab.key)}
          >
            <FontAwesomeIcon icon={tab.icon} />
            <span>{tab.label}</span>
            {tab.key === 'alerts' && summary.totalAlertsCount > 0 && (
              <span
                className={`inv-count-pill${
                  summary.outOfStockCount + summary.expiredCount > 0 ? ' danger' : ''
                }`}
              >
                {summary.totalAlertsCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Sub-Views */}
      {subTab === 'overview' && (
        <>
          {/* 6 KPI Cards */}
          <div className="inv-kpi-grid">
            <div className="inv-kpi-card">
              <div className="inv-kpi-top">
                <small>Total Ingredients</small>
                <span className="inv-kpi-icon">
                  <FontAwesomeIcon icon={faBoxesStacked} />
                </span>
              </div>
              <div className="inv-kpi-value accent">{summary.totalIngredients}</div>
              <span className="inv-kpi-sub">
                Across {summary.categoryDistribution.length} active categories
              </span>
            </div>

            <div className="inv-kpi-card">
              <div className="inv-kpi-top">
                <small>Total Available Stock</small>
                <span className="inv-kpi-icon">
                  <FontAwesomeIcon icon={faScaleBalanced} />
                </span>
              </div>
              {summary.comparableGroups.length === 0 ? (
                <>
                  <div className="inv-kpi-value">0</div>
                  <span className="inv-kpi-sub">No stock units recorded yet</span>
                </>
              ) : (
                <>
                  <div className="inv-unit-chips">
                    {summary.comparableGroups.map(group => (
                      <span
                        key={group.label}
                        className="inv-unit-chip"
                        title={group.rawBreakdown}
                      >
                        {formatNumber(group.value)} {group.unit}
                      </span>
                    ))}
                  </div>
                  <span className="inv-kpi-sub">
                    Grouped by compatible unit family (incompatible units never merged)
                  </span>
                </>
              )}
            </div>

            <div className="inv-kpi-card">
              <div className="inv-kpi-top">
                <small>Low Stock Items</small>
                <span className="inv-kpi-icon warm">
                  <FontAwesomeIcon icon={faTriangleExclamation} />
                </span>
              </div>
              <div className={`inv-kpi-value${summary.lowStockCount > 0 ? ' warm' : ''}`}>
                {summary.lowStockCount}
              </div>
              <span className="inv-kpi-sub">At or below minimum threshold</span>
            </div>

            <div className="inv-kpi-card">
              <div className="inv-kpi-top">
                <small>Out of Stock Items</small>
                <span className="inv-kpi-icon danger">
                  <FontAwesomeIcon icon={faCircleXmark} />
                </span>
              </div>
              <div className={`inv-kpi-value${summary.outOfStockCount > 0 ? ' danger' : ''}`}>
                {summary.outOfStockCount}
              </div>
              <span className="inv-kpi-sub">Requires immediate procurement</span>
            </div>

            <div className="inv-kpi-card">
              <div className="inv-kpi-top">
                <small>Expiring Soon (7 Days)</small>
                <span className="inv-kpi-icon warm">
                  <FontAwesomeIcon icon={faClock} />
                </span>
              </div>
              <div className={`inv-kpi-value${summary.expiringSoonCount > 0 ? ' warm' : ''}`}>
                {summary.expiringSoonCount}
              </div>
              <span className="inv-kpi-sub">
                {summary.expiredCount > 0
                  ? `${summary.expiredCount} item(s) already expired`
                  : 'No expired items detected'}
              </span>
            </div>

            <div className="inv-kpi-card">
              <div className="inv-kpi-top">
                <small>Total Inventory Value</small>
                <span className="inv-kpi-icon">
                  <FontAwesomeIcon icon={faIndianRupeeSign} />
                </span>
              </div>
              <div className="inv-kpi-value accent">
                {formatCurrencyINR(summary.totalValue)}
              </div>
              <span className="inv-kpi-sub">Calculated from live stock × unit cost</span>
            </div>
          </div>

          <AIInventoryInsights refreshTick={refreshTick} />

          {ingredients.length === 0 ? (
            <div className="inv-card">
              <div className="inv-empty">
                <span className="inv-empty-icon">
                  <FontAwesomeIcon icon={faBoxesStacked} />
                </span>
                <h4>Your inventory is currently empty</h4>
                <p>
                  Start by adding mess ingredients manually or load a realistic sample hostel inventory to test stock transactions, alerts, and meal consumption.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="inv-btn inv-btn-primary"
                    onClick={openAddIngredient}
                  >
                    <FontAwesomeIcon icon={faPlus} />
                    Add First Ingredient
                  </button>
                  <button
                    type="button"
                    className="inv-btn inv-btn-secondary"
                    onClick={handleLoadSampleData}
                  >
                    <FontAwesomeIcon icon={faDatabase} />
                    Load Mess Menu Inventory
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Category Distribution + Recent Transactions */}
              <div className="inv-two-col">
                <div className="inv-card">
                  <div className="inv-card-header">
                    <div>
                      <h3>Inventory Category Distribution</h3>
                      <p>Stock valuation and item breakdown by category.</p>
                    </div>
                  </div>

                  <div className="inv-chart-box">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.categoryDistribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="category" stroke="var(--text-secondary)" fontSize={12} />
                        <YAxis stroke="var(--text-secondary)" fontSize={12} />
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_STYLE}
                          formatter={(val, name) =>
                            name === 'totalValue'
                              ? [formatCurrencyINR(val), 'Category Value']
                              : [val, 'Ingredients']
                          }
                        />
                        <Bar dataKey="totalValue" fill="#138052" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="inv-compact-list" style={{ marginTop: 14 }}>
                    {summary.categoryDistribution.map(cat => (
                      <div key={cat.category} className="inv-compact-row">
                        <div className="inv-compact-row-main">
                          <strong>{cat.category}</strong>
                          <span>
                            {cat.itemCount} item{cat.itemCount === 1 ? '' : 's'} ·{' '}
                            {Object.entries(cat.units)
                              .map(([u, q]) => `${formatNumber(q)} ${u}`)
                              .join(', ')}
                          </span>
                        </div>
                        <strong>{formatCurrencyINR(cat.totalValue)}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="inv-card">
                  <div className="inv-card-header">
                    <div>
                      <h3>Recent Stock Transactions</h3>
                      <p>Latest stock movements across purchases and kitchen consumption.</p>
                    </div>
                    <button
                      type="button"
                      className="inv-link-btn"
                      onClick={() => setSubTab('history')}
                    >
                      View all
                    </button>
                  </div>

                  {recentTransactions.length === 0 ? (
                    <div className="inv-empty">
                      <h4>No transactions yet</h4>
                      <p>Record stock additions or meal consumption to build your audit trail.</p>
                    </div>
                  ) : (
                    <div className="inv-compact-list">
                      {recentTransactions.map(tx => (
                        <div key={tx.id} className="inv-compact-row">
                          <div className="inv-compact-row-main">
                            <strong>
                              {tx.ingredientName}{' '}
                              {tx.mealType && (
                                <span className="inv-badge inv-badge-meal" style={{ marginLeft: 4 }}>
                                  {tx.mealType}
                                </span>
                              )}
                            </strong>
                            <span>
                              {tx.type} · {tx.date} · {tx.reason}
                            </span>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span className={tx.delta >= 0 ? 'inv-delta-pos' : 'inv-delta-neg'}>
                              {tx.delta >= 0 ? `+${formatNumber(tx.delta)}` : formatNumber(tx.delta)}{' '}
                              {tx.unit}
                            </span>
                            <span className="inv-subtext">
                              Bal: {formatNumber(tx.updatedStock)} {tx.unit}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Low-Stock Alerts & Expiry Alerts */}
              <div className="inv-two-col">
                <div className="inv-card">
                  <div className="inv-card-header">
                    <div>
                      <h3>Low &amp; Out-of-Stock Alerts</h3>
                      <p>Ingredients at or below their minimum stock threshold.</p>
                    </div>
                    <button
                      type="button"
                      className="inv-link-btn"
                      onClick={() => setSubTab('alerts')}
                    >
                      Manage alerts
                    </button>
                  </div>

                  {outOfStockItems.length === 0 && lowStockItems.length === 0 ? (
                    <div className="inv-empty" style={{ padding: '24px 16px' }}>
                      <FontAwesomeIcon icon={faCircleCheck} style={{ color: 'var(--accent)', fontSize: 22 }} />
                      <p>All ingredients are above minimum stock thresholds.</p>
                    </div>
                  ) : (
                    <div className="inv-compact-list">
                      {[...outOfStockItems, ...lowStockItems].slice(0, 6).map(item => (
                        <div key={item.id} className="inv-compact-row">
                          <div className="inv-compact-row-main">
                            <strong>{item.name}</strong>
                            <span>
                              Available: {formatNumber(item.availableQuantity)} {item.unit} · Min:{' '}
                              {formatNumber(item.minThreshold)} {item.unit}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              className={`inv-badge ${
                                item.availableQuantity === 0 ? 'inv-badge-out' : 'inv-badge-low'
                              }`}
                            >
                              {item.availableQuantity === 0 ? 'Out of Stock' : 'Low Stock'}
                            </span>
                            <button
                              type="button"
                              className="inv-icon-btn"
                              onClick={() => openTransactionModal(item.id, 'Stock Added')}
                              title="Restock"
                            >
                              <FontAwesomeIcon icon={faPlus} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="inv-card">
                  <div className="inv-card-header">
                    <div>
                      <h3>Expiry Alerts</h3>
                      <p>Expired items and ingredients expiring within the next 7 days.</p>
                    </div>
                    <button
                      type="button"
                      className="inv-link-btn"
                      onClick={() => setSubTab('alerts')}
                    >
                      View all
                    </button>
                  </div>

                  {expiryInfo.expired.length === 0 && expiryInfo.expiringSoon.length === 0 ? (
                    <div className="inv-empty" style={{ padding: '24px 16px' }}>
                      <FontAwesomeIcon icon={faCircleCheck} style={{ color: 'var(--accent)', fontSize: 22 }} />
                      <p>No ingredients are expired or expiring in the next 7 days.</p>
                    </div>
                  ) : (
                    <div className="inv-compact-list">
                      {[...expiryInfo.expired, ...expiryInfo.expiringSoon].slice(0, 6).map(item => (
                        <div key={item.id} className="inv-compact-row">
                          <div className="inv-compact-row-main">
                            <strong>{item.name}</strong>
                            <span>
                              Stock: {formatNumber(item.availableQuantity)} {item.unit} · Expiry:{' '}
                              {item.expiryDate}
                            </span>
                          </div>
                          <span
                            className={`inv-badge ${
                              item.daysUntilExpiry < 0 ? 'inv-badge-expired' : 'inv-badge-expiring'
                            }`}
                          >
                            {item.daysUntilExpiry < 0
                              ? `Expired ${Math.abs(item.daysUntilExpiry)}d ago`
                              : item.daysUntilExpiry === 0
                              ? 'Expires today'
                              : `In ${item.daysUntilExpiry}d`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}

      {subTab === 'ingredients' && (
        <IngredientManagement
          ingredients={ingredients}
          onOpenAdd={openAddIngredient}
          onOpenEdit={openEditIngredient}
          onOpenTransaction={openTransactionModal}
          onChanged={bumpRefresh}
        />
      )}

      {subTab === 'meal' && (
        <MealConsumption
          ingredients={ingredients}
          mealConsumptions={mealConsumptions}
          onRecorded={bumpRefresh}
        />
      )}

      {subTab === 'alerts' && (
        <InventoryAlerts
          ingredients={ingredients}
          onOpenTransaction={openTransactionModal}
        />
      )}

      {subTab === 'history' && (
        <InventoryHistory transactionsVersion={refreshTick} />
      )}

      {/* Modals */}
      {showIngredientModal && (
        <IngredientForm
          ingredient={editingIngredient}
          onClose={() => {
            setShowIngredientModal(false)
            setEditingIngredient(null)
          }}
          onSaved={bumpRefresh}
        />
      )}

      {txModalState.open && (
        <StockTransactionModal
          ingredients={ingredients}
          defaultIngredientId={txModalState.ingredientId}
          defaultType={txModalState.type}
          onClose={() => setTxModalState({ open: false, ingredientId: '', type: 'Stock Added' })}
          onSaved={bumpRefresh}
        />
      )}
    </div>
  )
}
