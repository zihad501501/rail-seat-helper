import pytest

from bdrailway_bot.automation.checkpoints import CheckpointHandler
from bdrailway_bot.automation.workflow import BookingWorkflow
from bdrailway_bot.railway.booking import BookingStatus
from bdrailway_bot.railway.mock_client import MockScenario


@pytest.mark.asyncio
async def test_full_booking_flow_success_mock(mock_provider, sample_config):
    mock_provider.scenario = MockScenario.SUCCESS
    workflow = BookingWorkflow(
        client=mock_provider,
        config=sample_config,
        checkpoint_handler=CheckpointHandler(
            sample_config.human_checkpoint, confirm=lambda *_: True
        ),
    )
    result = await workflow.run()
    assert result.success is True
    assert result.status == BookingStatus.CONFIRMED
    assert result.pnr is not None


@pytest.mark.asyncio
async def test_booking_flow_no_seats_mock(mock_provider, sample_config):
    mock_provider.scenario = MockScenario.NO_SEATS
    workflow = BookingWorkflow(client=mock_provider, config=sample_config)
    result = await workflow.run()
    assert result.success is False
    assert result.status == BookingStatus.FAILED
    assert "No available seats" in result.message


@pytest.mark.asyncio
async def test_booking_flow_rate_limited_mock(mock_provider, sample_config):
    mock_provider.scenario = MockScenario.RATE_LIMITED
    workflow = BookingWorkflow(client=mock_provider, config=sample_config)
    result = await workflow.run()
    assert result.success is False
    assert result.status == BookingStatus.FAILED
    assert "Rate limited" in result.message


@pytest.mark.asyncio
async def test_booking_flow_session_expired_mock(mock_provider, sample_config):
    mock_provider.scenario = MockScenario.SESSION_EXPIRED
    workflow = BookingWorkflow(client=mock_provider, config=sample_config)
    result = await workflow.run()
    assert result.success is False
    assert result.status == BookingStatus.FAILED
    assert "Session expired" in result.message
