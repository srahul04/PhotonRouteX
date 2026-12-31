"""Default settings for the lightweight routing demonstration."""

GRID_SIZE = 8
NUM_FLOWS = 14
SEED = 7
PENALTY_WEIGHT = 2.0

# Simplified simulation model assumptions for visualization only; these are
# neither physical EDA sign-off values nor textbook constants.
LOSS_PER_HOP = 0.02
LOSS_PER_CROSSING = 0.15

OUTPUT_DIR = "outputs"

# Named teaching model. This is a graph abstraction, not a fabrication PDK.
MODEL_NAME = "PRX-Grid v1"
MODEL_CLASS = "Abstract 2D routing graph"
MODEL_CORE = "No processor core is modeled; the 8x8 fabric represents communication resources only"
FABRICATION_PDK = None
