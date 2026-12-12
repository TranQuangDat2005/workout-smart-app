import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { upsertFoodReference } from '../../desktop/foodReferenceStore';
import PantryInventoryWorkspace from './PantryInventoryWorkspace';

beforeEach(() => localStorage.clear());

async function seedFood() {
  await upsertFoodReference({ draft: {
    name: 'Gạo', base_mg: '100000', provenance: 'label', verification: 'verified', kind: 'single',
    allergen_state: 'verified', allergens: [], dietary_tags: ['vegetarian', 'vegan'], conversions: [],
    nutrition: { protein_mg: '2700', carb_mg: '28000', fat_mg: '300', energy_mcal: '130000' },
  } });
}

test('adds and removes inventory through revisioned movement flow', async () => {
  await seedFood();
  const user = userEvent.setup();
  render(<PantryInventoryWorkspace />);
  await act(async () => undefined);
  expect(await screen.findByRole('option', { name: 'Gạo' })).toBeTruthy();

  fireEvent.change(screen.getByLabelText(/Khối lượng/u), { target: { value: '500' } });
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi kho' }));
  expect(await screen.findByText('500 g')).toBeTruthy();

  await user.selectOptions(screen.getByLabelText('Thao tác'), 'remove');
  fireEvent.change(screen.getByLabelText(/Khối lượng/u), { target: { value: '125' } });
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi kho' }));
  expect(await screen.findByText('375 g')).toBeTruthy();
});

test('keeps prior inventory when removal exceeds stock', async () => {
  await seedFood();
  const user = userEvent.setup();
  render(<PantryInventoryWorkspace />);
  await act(async () => undefined);
  await user.selectOptions(await screen.findByLabelText('Thao tác'), 'remove');
  fireEvent.change(screen.getByLabelText(/Khối lượng/u), { target: { value: '1' } });
  await user.click(screen.getByRole('button', { name: 'Lưu thay đổi kho' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Không đủ tồn kho'));
  expect(screen.queryByText('-1g')).toBeNull();
});
