import LinkList from '../../ui/LinkList'

const SECTIONS = [
  { key: 'versions', label: 'Versions', to: '/admin/versions', detail: 'Choose the game version players see, and clear a preview channel’s data.' },
  { key: 'data', label: 'Data', to: '/admin/data', detail: 'Add a concept ship, sort the pictures the sync captured, and keep the item picture library.' },
  { key: 'sync', label: 'Sync', to: '/admin/sync', detail: 'Run the RSI and UEX syncs by hand, and see how recent syncs went.' },
  { key: 'cache', label: 'Cache', to: '/admin/cache', detail: 'Clear cached answers so the next request reads the database.' },
  { key: 'packs', label: 'Packs', to: '/admin/packs', detail: 'Upload and switch community localization packs, and refresh the base file.' },
  { key: 'users', label: 'Users', to: '/admin/users', detail: 'Change roles, ban, delete or sign in as an account, and make invite links.' },
]

export default function AdminOverview() {
  return <LinkList label="Admin sections" items={SECTIONS} />
}
