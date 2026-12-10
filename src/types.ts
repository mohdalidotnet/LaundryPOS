export type Row = Record<string, any>
export interface Page<T> { count: number; results: T[] }
export interface ApiError { status: number; message: string; fieldErrors: Record<string, string> }

export type Role = 'COUNTER_STAFF' | 'BRANCH_MANAGER' | 'DRIVER'

export interface Profile {
  user_id: number
  username: string
  user_full_name: string
  role_code: string
  tenant_id: number | null
  tenant_name: string | null
  branch_id: number | null
  driver_id: number | null
  currency?: string
}
export interface ScreenRight { ui_path: string; can_view: boolean; can_add: boolean; can_edit: boolean; can_delete: boolean }
export interface MenuModule { screens: ScreenRight[] }

export interface PriceItem { item_id: number; item_code: string; item_name: string; local_name: string | null; tax_percent: number; show_order?: number; icon?: string | null; dynamic_price?: boolean; dynamic_sized?: boolean }
export interface PriceService { service_type_id: number; service_type_name: string; service_local_name: string | null; extra_percent: number; reduction_percent: number }
export interface PriceMatrix { items: PriceItem[]; services: PriceService[]; rates: Record<string, { rate: number; active: boolean }> }

export interface Customer { customer_id: number; customer_name: string; mobile: string | null; whatsapp_no?: string | null; street?: string | null; zone?: string | null; customer_nature?: string; landmark?: string | null; building_no?: string | null; address?: string | null; pobox?: string | null; latitude?: string | null; longitude?: string | null }

export interface OrderLine { order_det_id: number; item_id: number; service_type_id: number; item_name: string; service_name: string; nos: number; unit_price: number; cost: number }
export interface Order {
  order_id: number; order_no: string; tag_code: string; order_date: string; delivery_on: string | null
  customer_id: number; customer_name: string; customer_mobile: string | null
  total_item: number; total_due: number; advance: number; balance: number
  payment_status: string; status: string; service_mode: string; inst_name?: string
  details?: OrderLine[]
  collections?: { collection_id: number; receipt_no: string; collected_amount: number; discount_amount?: number; tran_type: string; tran_ref?: string | null; business_date: string; active: boolean }[]
  deliveries?: Row[]
  previous_unpaid?: { count: number; total: number; orders: { order_id: number; order_no: string; order_date: string; balance: number }[] }
  credit_invoice?: { invoice_id: number; invoice_no: string; invoice_amount: number; balance: number; status: string } | null
}
export interface Delivery {
  delivery_id: number; order_id: number; order_no: string; customer_name: string; delivery_status: string
  driver_name: string | null; vehicle_no: string | null; received_by_name: string | null; delivered_at: string | null; created_at: string; notes: string | null
  assigned_date?: string | null; assigned_time?: string | null
}
export interface Booking {
  booking_id: number; customer_id: number; customer_name: string; customer_mobile: string | null
  pickup_address: string | null; landmark: string | null; building_no?: string | null; street?: string | null; zone?: string | null; booking_date: string; booking_time: string | null
  status: string; customer_notes: string | null; collected_on: string | null; collected_time: string | null
  pickup_given_by: string | null; vehicle_no: string | null
  customer_latitude?: string | null; customer_longitude?: string | null
}
